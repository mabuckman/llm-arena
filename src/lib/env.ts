function requireEnv(name: string) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function getSitePassword() {
  return requireEnv("SITE_PASSWORD");
}

export function getSessionSecret() {
  return requireEnv("SESSION_SECRET");
}

export function getOpenRouterApiKey() {
  return requireEnv("OPENROUTER_API_KEY");
}

export function getAppUrl() {
  return process.env.APP_URL;
}

export function getDatabaseFile() {
  return process.env.DATABASE_FILE ?? "./data/blind-test.sqlite";
}
