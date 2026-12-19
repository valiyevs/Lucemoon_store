// Every sample account has its own password, which the site owner sets as an environment variable
// (on Vercel: Project > Settings > Environment Variables, then redeploy). The plain passwords live only there:
// the build and the server turn them into PBKDF2 hashes, and only the hashes reach the site.
// An account whose variable is not set cannot sign in.
export const PASSWORD_ENV = {
  'admin@demo.az': 'LM_PASS_ADMIN',
  'satici1@demo.az': 'LM_PASS_SATICI1',
  'satici2@demo.az': 'LM_PASS_SATICI2',
  'satici3@demo.az': 'LM_PASS_SATICI3',
  'satici4@demo.az': 'LM_PASS_SATICI4',
  'satici5@demo.az': 'LM_PASS_SATICI5',
  'alici@demo.az': 'LM_PASS_ALICI'
};
export async function hashesFromEnv(env, hashPassword) {
  const out = {}; const skipped = [];
  for (const [email, name] of Object.entries(PASSWORD_ENV)) {
    const v = env[name];
    if (v && v.length >= 8) out[email] = await hashPassword(v, 120000); else skipped.push(name);
  }
  return { hashes: out, skipped };
}
