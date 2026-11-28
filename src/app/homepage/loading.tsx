// The homepage renders statically from brand copy, so the shared lots-grid
// skeleton (app/loading.tsx) does not match it. Return nothing to avoid a
// mismatched "Loading lots" flash on navigation.
export default function HomepageLoading() {
  return null;
}
