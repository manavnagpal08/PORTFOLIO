export const githubAccount = 'manavnagpal08';

// A featured entry already has a card in the project reel.
export const selectedProjects = new Map([
  ['Smart-Store-Intelligence', { featured: true }],
  ['blanket-run', { title: 'RELAY · The Blanket Run', screenshot: 'relay' }],
  ['campaigniq-marketing-intelligence', { title: 'HackerRank Orchestrate', screenshot: 'campaigniq' }],
  ['churn', { title: 'CHURN//ZERO', screenshot: 'churn' }],
  ['razor-pay', { title: 'BuyFlow', screenshot: 'buyflow' }],
  ['openswarm', { title: 'VEILON', screenshot: 'veilon' }],
  ['dell-final', { featured: true }],
  ['patranet-document-processing', { featured: true }],
  ['rakshatantra-monitoring-platform', { featured: true }],
  ['CLEAR-CROWD', { title: 'ClearCrowd AI', screenshot: 'clearcrowd' }],
  ['ScreenerPro', { featured: true }],
  ['screenerpro-campus-talent-os', { title: 'ScreenerPro Campus TalentOS', screenshot: 'talent-os' }],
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
