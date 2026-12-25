/**
 * Starting-point .gitignore patterns per stack. These are a short, hand-written list, not a copy of github/gitignore.
 * Compare with https://github.com/github/gitignore before relying on them for a real project.
 */
export interface GitignoreTemplate { id: string; label: string; patterns: string[] }

export const GITIGNORE_TEMPLATES: GitignoreTemplate[] = [
  { id: 'node', label: 'Node', patterns: ['node_modules/', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', '.pnpm-debug.log*', '.npm', '.eslintcache', '.env.local', '.env.*.local'] },
  { id: 'python', label: 'Python', patterns: ['__pycache__/', '*.py[cod]', '*$py.class', '*.so', '.venv/', 'venv/', 'env/', '*.egg-info/', '.pytest_cache/', '.mypy_cache/', '.coverage', 'htmlcov/', 'build/', 'dist/'] },
  { id: 'java', label: 'Java', patterns: ['*.class', '*.log', 'hs_err_pid*', 'replay_pid*', 'target/', '.gradle/', 'build/'] },
  { id: 'go', label: 'Go', patterns: ['*.exe', '*.exe~', '*.dll', '*.so', '*.dylib', '*.test', '*.out'] },
  { id: 'rust', label: 'Rust', patterns: ['target/', '**/*.rs.bk'] },
  { id: 'macos', label: 'macOS', patterns: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*', '.Spotlight-V100', '.Trashes'] },
  { id: 'windows', label: 'Windows', patterns: ['Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', '*.lnk'] },
  { id: 'jetbrains', label: 'JetBrains', patterns: ['.idea/', '*.iml', '*.iws', 'cmake-build-*/'] },
  { id: 'vscode', label: 'VS Code', patterns: ['.vscode/*', '!.vscode/settings.json', '!.vscode/tasks.json', '!.vscode/launch.json', '!.vscode/extensions.json', '*.code-workspace'] },
]
