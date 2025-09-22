import { WhopServerSdk } from "@whop/api";

// Debug: Log environment variables (remove in production)
console.log('Whop Config:', {
  appId: process.env.NEXT_PUBLIC_WHOP_APP_ID,
  apiKeyPrefix: process.env.WHOP_API_KEY?.substring(0, 10) + '...',
  agentUserId: process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID,
  companyId: process.env.NEXT_PUBLIC_WHOP_COMPANY_ID
});

const requiredEnvVars = [
  'NEXT_PUBLIC_WHOP_APP_ID',
  'WHOP_API_KEY',
  'NEXT_PUBLIC_WHOP_AGENT_USER_ID',
  'NEXT_PUBLIC_WHOP_COMPANY_ID'
] as const

for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    throw new Error(`Missing required Whop environment variable: ${key}`)
  }
}

const baseWhopSdk = WhopServerSdk({
  appId: process.env.NEXT_PUBLIC_WHOP_APP_ID!,
  appApiKey: process.env.WHOP_API_KEY!,
  onBehalfOfUserId: process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID,
  companyId: process.env.NEXT_PUBLIC_WHOP_COMPANY_ID,
});

export const whopSdk = baseWhopSdk
  .withCompany(process.env.NEXT_PUBLIC_WHOP_COMPANY_ID!)
  .withUser(process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID!);

// Utility function to get main experience ID
export async function getMainExperienceId(companyId: string): Promise<string> {
  try {
    const experiences = await whopSdk.experiences.listExperiences({
      companyId,
      first: 1,
      onAccessPass: true
    });

    return experiences.experiencesV2.nodes[0]?.id || '';
  } catch (error) {
    console.error('Failed to get main experience ID:', error);
    return '';
  }
}
