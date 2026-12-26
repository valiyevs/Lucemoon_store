// Which Vercel project may call the hosted API, and from which of its environments. Not secret: the check is Vercel's signature.
export const VERCEL = { team: 'valiyevshs-projects-569ffa0b', projectId: 'prj_kSxWMyfyk19duw6VYmclwN9HUt5k' };
// What each environment gets:
//   schema        its own tables (without one: lucemoon), so a test order never meets a real one
//   sampleData    an empty database is filled with the categories, the sample stores and their goods
//   roleSwitch    sample orders, and the password-free switch between the sample accounts
//   sampleOrders  false: the sample stores are marked as samples and only a sample account can order from them
//   cards         'test' = the test card page; false = cash on delivery only, until a bank is connected
//   admin         a real administrator, from the function's secrets LIVE_ADMIN_EMAIL and LIVE_ADMIN_PASSWORD
//   site          address used in links inside letters
//   previewLetters  the admin can read the letters; must stay off anywhere real people have accounts, a reset letter opens the account
const preview = { sampleData: true, roleSwitch: true, sampleOrders: false, cards: 'test', site: 'https://lucemoon-git-server-db-valiyevshs-projects-569ffa0b.vercel.app', previewLetters: true };
// Ready for the live site, but not switched on: it starts using the database only after its owner says so (docs/LIVE.md).
export const LIVE = { schema: 'lucemoon_live', sampleData: true, roleSwitch: false, sampleOrders: false, cards: false, admin: true, site: 'https://lucemoon.vercel.app', previewLetters: false };
export const ENVIRONMENTS = { preview };
