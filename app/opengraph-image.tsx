import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Ellora — Digital Experiences. Intelligent Solutions. Business Growth.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#F8F7F4",
          padding: 80,
          fontFamily: "Georgia, serif",
          color: "#222222",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="44" height="55" viewBox="0 0 32 40" fill="none">
            <path d="M3 39V16C3 8.82 8.82 3 16 3s13 5.82 13 13v23" stroke="#222222" strokeWidth="1.8" />
            <path d="M9.5 14.5v20M9.5 14.5h13M9.5 34.5h13M9.5 24.5h7.5" stroke="#222222" strokeWidth="2" />
            <circle cx="21.5" cy="24.5" r="2.6" fill="#B49A72" />
          </svg>
          <div style={{ fontSize: 34, letterSpacing: 14 }}>ELLORA</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 68, lineHeight: 1.1, maxWidth: 950 }}>
            Building digital experiences that move businesses forward.
          </div>
          <div style={{ marginTop: 32, fontSize: 24, letterSpacing: 4, color: "#846A43", fontFamily: "sans-serif" }}>
            WEB DEVELOPMENT · AI SOLUTIONS · BUSINESS AUTOMATION
          </div>
        </div>
        <div style={{ height: 2, width: 120, background: "#B49A72" }} />
      </div>
    ),
    size,
  );
}
