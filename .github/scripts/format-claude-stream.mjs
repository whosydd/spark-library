#!/usr/bin/env node
// Formats Claude Code stream-json output for GitHub Actions logs.
// Usage: format-claude-stream.mjs <raw-output-file>
// Reads stream-json lines from stdin, prints readable progress, and writes the
// final result text to <raw-output-file> when a result event arrives.

import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const reportPath = process.argv[2]
if (!reportPath) {
  console.error('usage: format-claude-stream.mjs <raw-output-file>')
  process.exit(2)
}

const startedAt = Date.now()
let lastEventAt = Date.now()
let events = 0
let deltaChars = 0
let phase = '启动中'
let lastActivity = '等待 Claude Code 输出'
let sawResult = false
let resultText = ''
let resultIsError = false
let resultSubtype = ''

function elapsedSeconds() {
  return Math.floor((Date.now() - startedAt) / 1000)
}

function log(message) {
  console.log(`[claude +${elapsedSeconds()}s] ${message}`)
}

function brief(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? {})
  return text.length > 180 ? `${text.slice(0, 177)}...` : text
}

function activity(message) {
  lastActivity = message
  lastEventAt = Date.now()
}

const heartbeat = setInterval(() => {
  log(
    `运行中：phase=${phase}，events=${events}，生成字符=${deltaChars}，已等待 ${elapsedSeconds()}s；最近活动=${lastActivity}`,
  )
}, 10_000)

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })

rl.on('line', (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  events += 1

  let event
  try {
    event = JSON.parse(trimmed)
  } catch {
    activity(`非 JSON 输出：${brief(trimmed)}`)
    log(lastActivity)
    return
  }

  const type = event.type

  if (type === 'system') {
    if (event.subtype === 'init') {
      phase = '初始化'
      activity(`model=${event.model ?? '?'} cwd=${event.cwd ?? '?'}`)
      log(`会话初始化：${lastActivity}`)
    } else if (event.subtype === 'status') {
      activity(`status=${event.status ?? '?'}`)
      if (phase !== '请求模型') {
        phase = '请求模型'
        log('正在请求模型响应…')
      }
    }
    return
  }

  if (type === 'stream_event') {
    const streamEvent = event.event ?? {}
    if (streamEvent.type === 'content_block_start') {
      const block = streamEvent.content_block ?? {}
      if (block.type === 'tool_use') {
        phase = '调用工具'
        activity(`开始工具 ${block.name ?? '?'}`)
        log(`开始调用工具：${block.name ?? '?'}`)
      } else if (block.type === 'thinking') {
        phase = '思考中'
      } else if (block.type === 'text') {
        phase = '生成评审文本'
      }
    } else if (streamEvent.type === 'content_block_delta') {
      const delta = streamEvent.delta ?? {}
      if (delta.type === 'text_delta' && delta.text) {
        deltaChars += delta.text.length
        phase = '生成评审文本'
        activity(`生成文本（累计 ${deltaChars} 字符）`)
      } else if (delta.type === 'thinking_delta' && delta.thinking) {
        deltaChars += delta.thinking.length
        phase = '思考中'
        activity(`思考中（累计 ${deltaChars} 字符）`)
      } else if (delta.type === 'input_json_delta' && delta.partial_json) {
        phase = '构造工具参数'
        activity('构造工具参数')
      }
    }
    return
  }

  if (type === 'assistant') {
    const content = event.message?.content ?? []
    for (const block of content) {
      if (block.type === 'tool_use') {
        phase = '调用工具'
        activity(`调用 ${block.name ?? '?'} ${brief(block.input)}`)
        log(`工具调用：${block.name ?? '?'} ${brief(block.input)}`)
      } else if (block.type === 'text' && block.text) {
        phase = '已生成文本'
        activity(`文本块 ${block.text.length} 字符`)
        log(`模型文本块：${block.text.length} 字符`)
      }
    }
    return
  }

  if (type === 'user') {
    const content = event.message?.content ?? []
    for (const block of content) {
      if (block.type === 'tool_result') {
        const label = block.is_error ? '错误' : '完成'
        activity(`工具返回${label}`)
        log(`工具返回：${label}`)
      }
    }
    return
  }

  if (type === 'result') {
    sawResult = true
    resultIsError = Boolean(event.is_error)
    resultSubtype = event.subtype ?? '?'
    resultText = typeof event.result === 'string' ? event.result : JSON.stringify(event.result ?? '')
    phase = '完成'
    activity(`result subtype=${resultSubtype} is_error=${resultIsError}`)
    log(`评审结束：subtype=${resultSubtype} is_error=${resultIsError}，输出 ${resultText.length} 字符`)
    writeFileSync(reportPath, resultText.endsWith('\n') ? resultText : `${resultText}\n`, 'utf8')
    return
  }
})

rl.on('close', () => {
  clearInterval(heartbeat)
  const quietSeconds = Math.floor((Date.now() - lastEventAt) / 1000)
  if (!sawResult) {
    log(`流结束但未收到 result 事件（最后活动 ${quietSeconds}s 前）`)
    process.exitCode = 2
    return
  }

  log('----- Claude 最终输出 -----')
  console.log(resultText)
  if (!resultText.endsWith('\n')) console.log('')
  log('----- Claude 最终输出结束 -----')
  process.exitCode = 0
})
