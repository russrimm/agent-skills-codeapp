import type { CategoryId } from './types.ts'

export interface CategoryDefinition {
  id: CategoryId
  label: string
  /** Lucide icon name (kebab-case). The UI maps this to a lucide-react component. */
  icon: string
  /** Tailwind 600-level accent used for the sidebar bar and dots. */
  color: string
  /**
   * Keyword hints for the catalog build's classifier. Matched case-insensitively
   * against the skill slug, name, and description. Earlier categories win ties.
   */
  keywords: readonly string[]
}

/**
 * Display order matches the sidebar. The first fifteen categories mirror the
 * reference design; the last three catch skills that do not fit them.
 */
export const CATEGORIES: readonly CategoryDefinition[] = [
  {
    id: 'documents-office',
    label: 'Documents & Office',
    icon: 'file-text',
    color: '#0084d1',
    keywords: ['docx', 'pptx', 'xlsx', 'pdf', 'pdfs', 'word document', 'word documents', 'powerpoint', 'excel', 'spreadsheet', 'spreadsheets', 'sheets', 'slides', 'slide deck', 'presentation', 'presentations', 'office document', 'office documents', 'markdown document', 'google docs', 'google doc', 'google sheets', 'google sheet', 'google slides', 'openxml', 'ooxml'],
  },
  {
    id: 'design-ui-ux',
    label: 'Design & UI/UX',
    icon: 'palette',
    color: '#c800de',
    keywords: ['ui/ux', 'ux', 'ui design', 'ux design', 'user interface', 'user experience', 'design system', 'design systems', 'design tokens', 'visual design', 'graphic design', 'web design', 'figma', 'typography', 'color palette', 'brand', 'branding', 'wireframe', 'mockup', 'style guide', 'accessibility', 'a11y', 'wcag', 'aesthetic', 'aesthetics', 'visual identity', 'logo'],
  },
  {
    id: 'frontend-web',
    label: 'Frontend & Web',
    icon: 'globe',
    color: '#4f39f6',
    keywords: ['react', 'next.js', 'nextjs', 'vue', 'svelte', 'angular', 'tailwind', 'css', 'html', 'frontend', 'front-end', 'web app', 'web apps', 'website', 'websites', 'vite', 'astro', 'remix', 'landing page', 'landing pages', 'web development', 'web components', 'jsx', 'webpack', 'shadcn', 'responsive', 'cms', 'wordpress'],
  },
  {
    id: 'mobile-desktop',
    label: 'Mobile & Desktop',
    icon: 'smartphone',
    color: '#0092b8',
    keywords: ['ios', 'android', 'swiftui', 'swift', 'kotlin', 'react native', 'expo', 'flutter', 'electron', 'tauri', 'macos', 'windows app', 'winui', 'wpf', 'maui', 'mobile app', 'desktop app', 'desktop apps', 'windows desktop', 'microsoft store', 'mobile', 'xcode', 'app store', 'google play'],
  },
  {
    id: 'coding-workflow',
    label: 'Coding Workflow',
    icon: 'git-branch',
    color: '#009966',
    keywords: ['git', 'commit', 'commits', 'pull request', 'pull requests', 'code review', 'refactor', 'refactoring', 'debug', 'debugging', 'tdd', 'worktree', 'branch', 'changelog', 'lint', 'linting', 'codebase', 'merge', 'rebase', 'monorepo', 'code quality', 'clean code', 'design patterns', 'software architecture', 'architecture', 'architectures', 'technical debt', 'ticket', 'tickets', 'backlog', 'pr', 'github issue', 'github issues', 'issue tracker', 'cqrs', 'event sourcing', 'migration', 'migrate', 'python', 'typescript', 'javascript', 'golang', 'ruby', 'php', 'csharp', 'c#', '.net', 'asp.net', 'c++', 'scala', 'nuget', 'npm', 'maven', 'gradle', 'type safety', 'generics', 'async', 'concurrency'],
  },
  {
    id: 'testing-qa',
    label: 'Testing & QA',
    icon: 'flask-conical',
    color: '#5ea500',
    keywords: ['test', 'tests', 'testing', 'qa', 'playwright', 'cypress', 'jest', 'vitest', 'pytest', 'e2e', 'end-to-end', 'unit test', 'unit tests', 'test coverage', 'code coverage', 'integration tests', 'regression', 'flaky', 'mutation testing', 'eval', 'evals'],
  },
  {
    id: 'browser-automation',
    label: 'Browser Automation',
    icon: 'mouse-pointer-click',
    color: '#009689',
    keywords: ['browser', 'browsers', 'puppeteer', 'selenium', 'scrape', 'scraping', 'web scraping', 'crawl', 'crawler', 'crawling', 'headless', 'web automation', 'browser automation', 'chrome devtools', 'screenshot', 'screenshots', 'webdriver', 'rpa', 'cdp'],
  },
  {
    id: 'ai-agent-engineering',
    label: 'AI & Agent Engineering',
    icon: 'bot',
    color: '#7f22fe',
    keywords: ['agent', 'agents', 'agentic', 'ai agent', 'multi-agent', 'subagent', 'subagents', 'llm', 'llms', 'prompt', 'prompts', 'prompt engineering', 'mcp', 'rag', 'embedding', 'embeddings', 'openai', 'anthropic', 'gemini', 'langchain', 'skill', 'skills', 'foundry', 'model context protocol', 'ai', 'ml', 'generative ai', 'machine learning', 'deep learning', 'fine-tuning', 'pytorch', 'tensorflow', 'chatbot', 'hugging face'],
  },
  {
    id: 'cloud-devops',
    label: 'Cloud & DevOps',
    icon: 'cloud',
    color: '#155dfc',
    keywords: ['aws', 'gcp', 'google cloud', 'kubernetes', 'k8s', 'aks', 'docker', 'dockerfile', 'dockerfiles', 'containerize', 'container', 'containers', 'terraform', 'bicep', 'ci/cd', 'github actions', 'deploy', 'deployment', 'deployments', 'infrastructure', 'devops', 'serverless', 'cloudflare', 'vercel', 'netlify', 'helm', 'observability', 'monitoring', 'telemetry', 'opentelemetry', 'application insights', 'app insights', 'azure monitor', 'azure advisor', 'azure resource', 'azure resources', 'resource groups', 'sentry', 'incident', 'incidents', 'sre', 'cloud', 'iac', 'iot', 'linux', 'systemd', 'app service', 'container apps', 'resource group', 'arm template', 'ansible', 'virtual machine', 'vm', 'vmss', 'azure functions'],
  },
  {
    id: 'sdks-apis',
    label: 'SDKs & APIs',
    icon: 'braces',
    color: '#62748e',
    keywords: ['sdk', 'sdks', 'sdk for', 'api', 'apis', 'rest api', 'restful', 'graphql', 'openapi', 'swagger', 'grpc', 'webhook', 'webhooks', 'client library', 'endpoint', 'endpoints', 'stripe', 'twilio'],
  },
  {
    id: 'data-databases',
    label: 'Data & Databases',
    icon: 'database',
    color: '#e17100',
    keywords: ['database', 'databases', 'sql', 'nosql', 'postgres', 'postgresql', 'mysql', 'sqlite', 'mongodb', 'redis', 'supabase', 'cosmos', 'cosmos db', 'data pipeline', 'data engineering', 'data science', 'data analysis', 'data warehouse', 'data lake', 'etl', 'dataframe', 'pandas', 'analytics', 'dataset', 'datasets', 'warehouse', 'bigquery', 'snowflake', 'kusto', 'kql', 'qdrant', 'vector database', 'storage', 'blob'],
  },
  {
    id: 'security-compliance',
    label: 'Security & Compliance',
    icon: 'shield-check',
    color: '#e7000b',
    keywords: ['security', 'vulnerability', 'vulnerabilities', 'owasp', 'compliance', 'audit', 'threat', 'threats', 'secret', 'secrets', 'authentication', 'authorization', 'oauth', 'entra', 'pentest', 'penetration testing', 'cve', 'sast', 'privacy', 'gdpr', 'soc 2', 'iso 27001', 'iso 13485', 'iso 14971', 'hipaa', 'pci', 'regulatory', 'medical device', 'qms', 'fda', 'capa', 'quality management', 'risk management', 'reverse engineering', 'binary analysis', 'disassembly', 'encryption', 'cryptography', 'rbac', 'iam', 'zero trust', 'malware', 'forensics'],
  },
  {
    id: 'video-image-audio',
    label: 'Video, Image & Audio',
    icon: 'clapperboard',
    color: '#ec003f',
    keywords: ['video', 'videos', 'image', 'images', 'audio', 'speech', 'voice', 'music', 'ffmpeg', 'animation', 'animations', 'remotion', 'photo', 'photos', 'illustration', 'diagram', 'diagrams', 'svg', 'gif', 'podcast', 'transcribe', 'transcription', 'tts', 'text-to-speech', 'subtitles', 'captions', 'motion graphics', 'hyperframes', 'lottie', 'shader', 'sound', 'generative art', 'algorithmic art', 'p5.js'],
  },
  {
    id: 'writing-communications',
    label: 'Writing & Communications',
    icon: 'pen-line',
    color: '#f54a00',
    keywords: ['writer', 'technical writing', 'creative writing', 'copywriting', 'blog', 'blog post', 'article', 'articles', 'essay', 'newsletter', 'email', 'emails', 'communication', 'communications', 'comms', 'documentation', 'readme', 'translate', 'translation', 'localization', 'tone', 'social media', 'press release', 'proofread', 'grammar', 'prose', 'storytelling'],
  },
  {
    id: 'productivity-workplace',
    label: 'Productivity & Workplace',
    icon: 'briefcase',
    color: '#d08700',
    keywords: ['productivity', 'calendar', 'meeting', 'meetings', 'notes', 'note-taking', 'todo', 'to-do', 'inbox', 'slack', 'teams', 'notion', 'obsidian', 'jira', 'workplace', 'onboarding', 'project management', 'sharepoint', 'outlook', 'planner', 'gws', 'gmail', 'google workspace', 'workspace', 'google calendar', 'google drive', 'google chat', 'google meet', 'google tasks', 'google forms', 'google classroom', 'apps script', 'contacts', 'task list', 'task lists', 'standup', 'standups', 'agenda', 'reminders', 'time management', 'knowledge base', 'confluence', 'trello', 'asana'],
  },
  {
    id: 'business-marketing',
    label: 'Business & Marketing',
    icon: 'line-chart',
    color: '#e60076',
    keywords: ['marketing', 'seo', 'sales', 'finance', 'financial', 'accounting', 'business', 'startup', 'startups', 'pricing', 'crm', 'growth', 'ads', 'advertising', 'customer', 'customers', 'product management', 'product manager', 'invoice', 'invoicing', 'billing', 'payment', 'payments', 'revenue', 'deal', 'deals', 'discount', 'roi', 'competitor', 'competitive', 'executive', 'c-level', 'ceo', 'cfo', 'go-to-market', 'gtm', 'b2b', 'saas', 'conversion', 'campaign', 'campaigns', 'lead generation', 'budget', 'procurement', 'vendor', 'forecast', 'positioning'],
  },
  {
    id: 'science-research',
    label: 'Science & Research',
    icon: 'microscope',
    color: '#9810fa',
    keywords: ['research', 'scientific', 'science', 'biology', 'biological', 'bioinformatics', 'chemistry', 'chemical', 'physics', 'academic', 'paper', 'papers', 'literature', 'statistics', 'bayesian', 'genomics', 'clinical', 'math', 'mathematics', 'scholarly', 'peer review', 'citation', 'citations', 'pubmed', 'protein', 'proteins', 'gene', 'genes', 'genome', 'genomic', 'sequencing', 'sequence analysis', 'rna', 'dna', 'pcr', 'primers', 'amplicon', 'phylogenetic', 'molecule', 'molecules', 'molecular', 'drug', 'drugs', 'compound', 'compounds', 'microscopy', 'cytometry', 'cell', 'cells', 'crispr', 'cryo-em', 'nmr', 'spectroscopy', 'quantum', 'materials', 'fluid dynamics', 'survival analysis', 'astronomy', 'neuroscience', 'ecology', 'epidemiology', 'pharmacology', 'biomedical', 'proteomics', 'metabolomics', 'laboratory', 'experiment', 'experiments', 'hypothesis'],
  },
  {
    id: 'other',
    label: 'Other',
    icon: 'layers',
    color: '#71717b',
    keywords: [],
  },
]

const BY_ID = new Map<CategoryId, CategoryDefinition>(CATEGORIES.map((c) => [c.id, c]))

export function getCategory(id: CategoryId): CategoryDefinition {
  const category = BY_ID.get(id)
  if (!category) throw new Error(`Unknown category: ${id}`)
  return category
}

export const CATEGORY_ORDER: readonly CategoryId[] = CATEGORIES.map((c) => c.id)
