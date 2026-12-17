import * as fs from "node:fs";
import * as path from "node:path";

export const REVIEW_ENGINES = ["pi", "claude"] as const;
export type ReviewEngine = (typeof REVIEW_ENGINES)[number];

export const DEFAULT_STANDARDS_MODEL = "opencode-go/muse-ember-1.1";
export const DEFAULT_SPEC_MODEL = "opencode-go/kimi-k3.1-pro";

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

export interface FanoutConfig {
  review: {
    engine: ReviewEngine;
    models: {
      standards: string;
      spec: string;
    };
    thinking: {
      standards: ThinkingLevel;
      spec: ThinkingLevel;
    };
  };
}

export function defaultFanoutConfig(): FanoutConfig {
  return {
    review: {
      engine: "pi",
      models: {
        standards: DEFAULT_STANDARDS_MODEL,
        spec: DEFAULT_SPEC_MODEL,
      },
      thinking: {
        standards: "high",
        spec: "high",
      },
    },
  };
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Load optional `<cwd>/.pi/fanout.json`.
 *
 * Missing file → defaults. Bad JSON or bad field types → defaults plus a warning;
 * a broken config must not stop code review from running.
 */
export function loadFanoutConfig(cwd: string): { config: FanoutConfig; warning?: string } {
  const config = defaultFanoutConfig();
  const file = path.join(cwd, ".pi", "fanout.json");
  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch {
    return { config };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return { config, warning: `无法解析 ${file}：${error instanceof Error ? error.message : String(error)}；已使用默认配置。` };
  }
  if (!parsed || typeof parsed !== "object") {
    return { config, warning: `${file} 需要是 JSON 对象；已使用默认配置。` };
  }

  const warnings: string[] = [];
  const review = (parsed as Record<string, unknown>).review;
  if (review !== undefined) {
    if (!review || typeof review !== "object") {
      warnings.push("review 需要是对象");
    } else {
      const reviewObject = review as Record<string, unknown>;
      if (reviewObject.engine !== undefined) {
        if (nonEmptyString(reviewObject.engine) && (REVIEW_ENGINES as readonly string[]).includes(reviewObject.engine)) {
          config.review.engine = reviewObject.engine as ReviewEngine;
        } else {
          warnings.push(`review.engine 只能是 ${REVIEW_ENGINES.join(" | ")}`);
        }
      }
      if (reviewObject.models !== undefined) {
        if (!reviewObject.models || typeof reviewObject.models !== "object") {
          warnings.push("review.models 需要是对象");
        } else {
          const models = reviewObject.models as Record<string, unknown>;
          if (models.standards !== undefined) {
            if (nonEmptyString(models.standards)) config.review.models.standards = models.standards.trim();
            else warnings.push("review.models.standards 需要是非空字符串");
          }
          if (models.spec !== undefined) {
            if (nonEmptyString(models.spec)) config.review.models.spec = models.spec.trim();
            else warnings.push("review.models.spec 需要是非空字符串");
          }
        }
      }
      if (reviewObject.thinking !== undefined) {
        if (!reviewObject.thinking || typeof reviewObject.thinking !== "object") {
          warnings.push("review.thinking 需要是对象");
        } else {
          const thinking = reviewObject.thinking as Record<string, unknown>;
          for (const axis of ["standards", "spec"] as const) {
            if (thinking[axis] === undefined) continue;
            const value = thinking[axis];
            if (nonEmptyString(value) && (THINKING_LEVELS as readonly string[]).includes(value)) {
              config.review.thinking[axis] = value as ThinkingLevel;
            } else {
              warnings.push(`review.thinking.${axis} 只能是 ${THINKING_LEVELS.join(" | ")}`);
            }
          }
        }
      }
    }
  }

  if (warnings.length > 0) {
    return { config, warning: `${file} 有无效字段：${warnings.join("；")}；无效字段已使用默认值。` };
  }
  return { config };
}
