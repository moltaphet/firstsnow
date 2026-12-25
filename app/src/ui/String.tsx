import { useLayoutEffect, useRef } from "react";

/** The red string that ties the paper tag to the globe. Redrawn when either one changes size. */
export function TagString() {
  const ref = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const svg = ref.current!, wrap = svg.parentElement!;
    const canvas = document.querySelector<HTMLCanvasElement>(".globe canvas")!;
    const draw = () => {
      const tag = wrap.querySelector<HTMLElement>(".tag")!;
      const w = wrap.getBoundingClientRect(), g = canvas.getBoundingClientRect();
      // The hole sits 27px under the tag's top edge; the tag is turned by 1.2 degrees about its middle.
      const x = tag.offsetLeft + tag.offsetWidth / 2 + (tag.offsetHeight / 2 - 27) * Math.sin(0.021), y = tag.offsetTop + 27;
      // The glass in the picture: its radius and middle are fixed shares of the canvas height.
      const r = g.height * 0.376, a = 0.42;
      const X = g.left + g.width / 2 + r * Math.cos(a) - w.left, Y = g.top + g.height * 0.4365 - r * Math.sin(a) - w.top;
      const [slack, tight] = svg.querySelectorAll("path");
      const lift = Math.min(y, Y) - 74;
      slack.setAttribute("d", `M${X} ${Y}C${X + 14} ${lift} ${x - 74} ${lift} ${x} ${y}`);
      tight.setAttribute("d", `M${X + 3} ${Y + 7}C${X + 44} ${lift + 52} ${x - 84} ${lift + 34} ${x} ${y}`);
    };
    const ro = new ResizeObserver(draw);
    ro.observe(canvas); ro.observe(wrap); ro.observe(document.body);
    draw();
    return () => ro.disconnect();
  }, []);

  return <svg ref={ref} className="string" aria-hidden="true"><path /><path /></svg>;
}
