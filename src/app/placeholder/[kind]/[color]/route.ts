// Generates simple product illustrations for seed data (no external image hosts needed).
const shapes: Record<string, (c: string) => string> = {
  backpack: (c) => `
    <rect x="130" y="70" width="140" height="40" rx="20" fill="none" stroke="${c}" stroke-width="14"/>
    <rect x="95" y="100" width="210" height="250" rx="48" fill="${c}"/>
    <rect x="130" y="230" width="140" height="90" rx="20" fill="#000" opacity=".15"/>
    <rect x="185" y="245" width="30" height="8" rx="4" fill="#fff" opacity=".6"/>`,
  tote: (c) => `
    <path d="M150 140 Q150 70 200 70 Q250 70 250 140" fill="none" stroke="${c}" stroke-width="12"/>
    <path d="M100 140 H300 L285 350 H115 Z" fill="${c}"/>
    <path d="M100 140 H300 L298 165 H102 Z" fill="#000" opacity=".12"/>`,
  sling: (c) => `
    <path d="M110 90 L290 300" stroke="${c}" stroke-width="10" opacity=".7"/>
    <rect x="110" y="180" width="200" height="150" rx="30" fill="${c}"/>
    <path d="M110 230 Q210 260 310 230" fill="none" stroke="#000" stroke-width="5" opacity=".18"/>
    <circle cx="210" cy="255" r="9" fill="#fff" opacity=".7"/>`,
  laptop: (c) => `
    <rect x="80" y="110" width="240" height="210" rx="22" fill="${c}"/>
    <rect x="165" y="80" width="70" height="40" rx="12" fill="none" stroke="${c}" stroke-width="12"/>
    <rect x="80" y="180" width="240" height="10" fill="#000" opacity=".15"/>
    <rect x="185" y="172" width="30" height="26" rx="5" fill="#fff" opacity=".6"/>`,
  duffel: (c) => `
    <path d="M150 170 Q200 100 250 170" fill="none" stroke="${c}" stroke-width="12"/>
    <rect x="70" y="170" width="260" height="140" rx="70" fill="${c}"/>
    <rect x="90" y="200" width="220" height="8" rx="4" fill="#fff" opacity=".5"/>`,
  bottle: (c) => `
    <rect x="175" y="50" width="50" height="40" rx="10" fill="#333"/>
    <path d="M170 90 H230 Q240 120 255 130 V340 Q255 360 235 360 H165 Q145 360 145 340 V130 Q160 120 170 90 Z" fill="${c}"/>
    <rect x="145" y="190" width="110" height="70" fill="#fff" opacity=".22"/>
    <rect x="165" y="140" width="10" height="180" rx="5" fill="#fff" opacity=".35"/>`,
  flask: (c) => `
    <rect x="165" y="40" width="70" height="50" rx="12" fill="#444"/>
    <rect x="150" y="85" width="100" height="280" rx="34" fill="${c}"/>
    <rect x="150" y="110" width="100" height="10" fill="#000" opacity=".15"/>
    <rect x="168" y="140" width="10" height="190" rx="5" fill="#fff" opacity=".35"/>`,
  sipper: (c) => `
    <path d="M200 30 V80" stroke="#444" stroke-width="10" stroke-linecap="round"/>
    <rect x="160" y="70" width="80" height="35" rx="10" fill="#444"/>
    <path d="M150 100 H250 L240 360 H160 Z" fill="${c}"/>
    <path d="M215 100 Q285 120 275 210 Q270 240 245 240" fill="none" stroke="${c}" stroke-width="14"/>
    <rect x="170" y="130" width="10" height="190" rx="5" fill="#fff" opacity=".35"/>`,
};

export async function GET(_: Request, { params }: { params: Promise<{ kind: string; color: string }> }) {
  const { kind, color } = await params;
  const hex = /^[0-9a-fA-F]{6}$/.test(color.replace(".svg", "")) ? `#${color.replace(".svg", "")}` : "#8b5e3c";
  const draw = Object.hasOwn(shapes, kind) ? shapes[kind] : shapes.tote;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="#eef1f5"/>
  <ellipse cx="200" cy="368" rx="120" ry="12" fill="#000" opacity=".08"/>
  ${draw(hex)}
</svg>`;
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
  });
}
