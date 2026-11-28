import { MapExplorer } from "@/components/explorer/map-explorer";
import { JsonLd } from "@/components/seo/json-ld";
import { homeGraph } from "@/lib/seo";

export default function Home() {
  return (
    <>
      <JsonLd data={homeGraph()} />
      <script dangerouslySetInnerHTML={{ __html: "document.body.classList.add('show-map-view')" }} />
      <MapExplorer mapOnly />
    </>
  );
}
