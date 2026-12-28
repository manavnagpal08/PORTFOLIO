export const githubAccount = 'manavnagpal08';

// A featured entry already has a card in the project reel.
export const selectedProjects = new Map([
  ['Smart-Store-Intelligence', { featured: true }],
  ['blanket-run', { title: 'RELAY · The Blanket Run', cover: 'RELAY' }],
  ['campaigniq-marketing-intelligence', { title: 'HackerRank Orchestrate', cover: 'CampaignIQ' }],
  ['churn', { title: 'CHURN//ZERO', cover: 'CHURN//ZERO' }],
  ['razor-pay', { title: 'BuyFlow', cover: 'BuyFlow' }],
  ['openswarm', { title: 'VEILON', cover: 'VEILON' }],
  ['dell-final', { featured: true }],
  ['patranet-document-processing', { featured: true }],
  ['rakshatantra-monitoring-platform', { featured: true }],
  ['CLEAR-CROWD', { title: 'ClearCrowd AI', artwork: 'portfolio-assets/clearcrowd.webp' }],
  ['ScreenerPro', { featured: true }],
  ['screenerpro-campus-talent-os', { title: 'ScreenerPro Campus TalentOS', cover: 'TalentOS' }],
]);

let savedGitHub;
export function loadSavedGitHub() {
  savedGitHub ??= fetch(new URL('./portfolio-assets/github-snapshot.json', import.meta.url), {
    signal: AbortSignal.timeout(6500),
  }).then((response) => {
    if (!response.ok) throw new Error('Saved GitHub data is unavailable');
    return response.json();
  }).catch((error) => {
    savedGitHub = undefined;
    throw error;
  });
  return savedGitHub;
}
