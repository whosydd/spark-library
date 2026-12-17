export interface RenderInput {
  template: string;
  fanoutDir: string;
  reviewEngine: string;
  standardsModel: string;
  specModel: string;
  standardsThinking: string;
  specThinking: string;
  argumentsText: string;
  cwd: string;
}

/** Substitute the placeholders in FANOUT.md; unknown placeholders stay visible on purpose. */
export function renderFanoutInstructions(input: RenderInput): string {
  return input.template
    .replaceAll("{{FANOUT_DIR}}", input.fanoutDir)
    .replaceAll("{{CWD}}", input.cwd)
    .replaceAll("{{REVIEW_ENGINE}}", input.reviewEngine)
    .replaceAll("{{STANDARDS_MODEL}}", input.standardsModel)
    .replaceAll("{{SPEC_MODEL}}", input.specModel)
    .replaceAll("{{STANDARDS_THINKING}}", input.standardsThinking)
    .replaceAll("{{SPEC_THINKING}}", input.specThinking)
    .replaceAll("{{ARGUMENTS}}", input.argumentsText.trim() || "(空)");
}
