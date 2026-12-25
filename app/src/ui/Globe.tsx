import { useEffect, useRef, useState } from "react";
import type { Look } from "../lib/scene";

type Scene = ReturnType<(typeof import("../lib/scene"))["createGlobe"]>;

/** The snow globe. Drag to turn it, shake it for a preview of the snow. */
export function Globe({ look, label }: { look: Look; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const latest = useRef(look);
  const [broken, setBroken] = useState(false);
  latest.current = look;

  useEffect(() => {
    let gone = false;
    import("../lib/scene")
      .then(({ createGlobe }) => {
        if (gone) return;
        scene.current = createGlobe(ref.current!);
        scene.current.set(latest.current);
      })
      .catch(() => setBroken(true));
    return () => { gone = true; scene.current?.dispose(); scene.current = null; };
  }, []);
  useEffect(() => { scene.current?.set(look); }, [look.seed, look.snowing, look.gift]);

  return (
    <div className="globe">
      <canvas ref={ref} role="img" aria-label={label} />
      {broken ? <p className="small">This browser cannot draw the globe, but gifts still work.</p> : <button className="shake" onClick={() => scene.current?.shake()}>Shake it</button>}
    </div>
  );
}
