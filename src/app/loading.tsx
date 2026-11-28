// The map route has its own #explorer-loading screen and the content routes are
// prerendered, so the shared "Loading lots" skeleton only flashed mismatched.
// Render nothing during navigation instead.
export default function Loading() {
  return null;
}
