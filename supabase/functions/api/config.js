// Which Vercel project may call the hosted API, and from which of its environments. Not secret: the check is Vercel's signature.
export const VERCEL = { team: 'valiyevshs-projects-569ffa0b', projectId: 'prj_kSxWMyfyk19duw6VYmclwN9HUt5k' };
// preview = the test address: sample stores, role switch, test card payment.
// production is left out on purpose: the live site starts using this database only after its owner says so.
// site = address used in links inside letters. While no mail service is connected, letters are only written down, and on the
// test address the admin can read them (previewLetters); that must stay off anywhere real people have accounts.
export const ENVIRONMENTS = { preview: { sampleData: true, site: 'https://lucemoon-git-server-db-valiyevshs-projects-569ffa0b.vercel.app', previewLetters: true } };
