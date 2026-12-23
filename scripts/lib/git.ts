import { spawn } from 'node:child_process'

export interface GitResult {
  code: number | null
  stdout: string
  stderr: string
}

/**
 * Settings that keep every git call anonymous, non-interactive, and
 * independent of the host's line-ending or symlink configuration.
 */
const GIT_CONFIG = [
  'credential.helper=',
  'core.askPass=',
  'core.longpaths=true',
  'core.autocrlf=false',
  'core.symlinks=false',
  'core.quotePath=false',
  'advice.detachedHead=false',
  // Background daemons keep handles on the clone and make the final directory move fail on Windows.
  'core.fsmonitor=false',
  'core.untrackedCache=false',
  'gc.auto=0',
  'maintenance.auto=false',
]

export function runGit(args: readonly string[], options: { cwd?: string; timeoutMs?: number } = {}): Promise<GitResult> {
  const { cwd, timeoutMs = 5 * 60_000 } = options
  const configArgs = GIT_CONFIG.flatMap((entry) => ['-c', entry])
  return new Promise((resolve, reject) => {
    const child = spawn('git', [...configArgs, ...args], {
      cwd,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ASKPASS: '', SSH_ASKPASS: '' },
    })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill()
    }, timeoutMs)
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk))
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk))
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (timedOut) reject(new Error(`git ${args[0]} timed out after ${timeoutMs / 1000}s`))
      else resolve({ code, stdout, stderr })
    })
  })
}

/** Runs git and throws with the last stderr line when it exits non-zero. */
export async function git(args: readonly string[], options: { cwd?: string; timeoutMs?: number } = {}): Promise<string> {
  const result = await runGit(args, options)
  if (result.code !== 0) {
    const detail = result.stderr.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' | ')
    throw new Error(`git ${args[0]} failed (exit ${result.code}): ${detail || 'no output'}`)
  }
  return result.stdout
}
