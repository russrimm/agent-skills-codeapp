/**
 * Verified first-party publishers, keyed by lowercase GitHub owner login.
 * A skill is "Official" when its repository owner appears here, except for community-contributed
 * collections (see `isOfficialRepo`). Add an owner only when the organization is clearly the vendor of the
 * product its skills are about (a GitHub-verified domain, or an established product site that matches).
 */
export const OFFICIAL_PUBLISHERS: Readonly<Record<string, string>> = {
  anthropics: 'Anthropic',
  openai: 'OpenAI',
  'vercel-labs': 'Vercel',
  vercel: 'Vercel',
  microsoft: 'Microsoft',
  azure: 'Microsoft',
  'azure-samples': 'Microsoft',
  github: 'GitHub',
  googleworkspace: 'Google Workspace',
  google: 'Google',
  'google-gemini': 'Google',
  googlecloudplatform: 'Google Cloud',
  'minimax-ai': 'MiniMax',
  huggingface: 'Hugging Face',
  cloudflare: 'Cloudflare',
  stripe: 'Stripe',
  supabase: 'Supabase',
  getsentry: 'Sentry',
  hashicorp: 'HashiCorp',
  netlify: 'Netlify',
  figma: 'Figma',
  expo: 'Expo',
  'remotion-dev': 'Remotion',
  'heygen-com': 'HeyGen',
  nvidia: 'NVIDIA',
  awslabs: 'AWS',
  aws: 'AWS',
  'langchain-ai': 'LangChain',
  mongodb: 'MongoDB',
  neondatabase: 'Neon',
  prisma: 'Prisma',
  shopify: 'Shopify',
  twilio: 'Twilio',
  elastic: 'Elastic',
  datadog: 'Datadog',
  docker: 'Docker',
  pulumi: 'Pulumi',
  playwright: 'Playwright',
  firebase: 'Firebase',
  'genkit-ai': 'Genkit',
  'google-labs-code': 'Google Labs',
  googlechrome: 'Google Chrome',
  larksuite: 'Lark',
  tencent: 'Tencent',
  binance: 'Binance',
  'solana-foundation': 'Solana Foundation',
  convex: 'Convex',
  clerk: 'Clerk',
  'better-auth': 'Better Auth',
  firecrawl: 'Firecrawl',
  'browser-use': 'Browser Use',
  'browser-act': 'BrowserAct',
  'mastra-ai': 'Mastra',
  amplitude: 'Amplitude',
  nrwl: 'Nx',
  greensock: 'GreenSock',
  obsidianmd: 'Obsidian',
  'shadcn-ui': 'shadcn/ui',
  'higgsfield-ai': 'Higgsfield',
  stablyai: 'Stably',
  'momentic-ai': 'Momentic',
  'currents-dev': 'Currents',
  insforge: 'InsForge',
}

export function isOfficialPublisher(login: string): boolean {
  return Object.hasOwn(OFFICIAL_PUBLISHERS, login.toLowerCase())
}

/**
 * Repositories owned by an official publisher that exist to collect community contributions.
 * Hosting them does not make each skill first-party, so they never earn the Official badge.
 */
const COMMUNITY_CONTRIBUTED_REPOS: ReadonlySet<string> = new Set(['github/awesome-copilot'])

/** True when `owner/name` is first-party: an official owner's repository that is not a community collection. */
export function isOfficialRepo(repo: string): boolean {
  const [owner = ''] = repo.split('/')
  return isOfficialPublisher(owner) && !COMMUNITY_CONTRIBUTED_REPOS.has(repo.toLowerCase())
}

/** Display name for a GitHub owner; falls back to the login itself. */
export function publisherDisplayName(login: string): string {
  const key = login.toLowerCase()
  return Object.hasOwn(OFFICIAL_PUBLISHERS, key) ? OFFICIAL_PUBLISHERS[key] : login
}
