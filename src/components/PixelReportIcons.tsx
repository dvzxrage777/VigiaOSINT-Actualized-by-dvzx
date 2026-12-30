interface PixelIconProps {
  className?: string;
}

/**
 * Pixel-arcade 16x16 shield icon with fracture bolt for Vazamentos (matching OathNet style).
 */
export function PixelBreachIcon({ className = 'w-5 h-5' }: PixelIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Shield outline */}
      <rect x="3" y="1" width="10" height="1" fill="#FDA4AF" />
      <rect x="2" y="2" width="1" height="7" fill="#FB7185" />
      <rect x="13" y="2" width="1" height="7" fill="#FB7185" />
      <rect x="3" y="9" width="1" height="2" fill="#F43F5E" />
      <rect x="12" y="9" width="1" height="2" fill="#F43F5E" />
      <rect x="4" y="11" width="1" height="2" fill="#E11D48" />
      <rect x="11" y="11" width="1" height="2" fill="#E11D48" />
      <rect x="5" y="13" width="2" height="1" fill="#E11D48" />
      <rect x="9" y="13" width="2" height="1" fill="#E11D48" />
      <rect x="7" y="14" width="2" height="1" fill="#BE123C" />

      {/* Inner dark fill */}
      <rect x="3" y="2" width="10" height="7" fill="#2A1021" />
      <rect x="4" y="9" width="8" height="2" fill="#2A1021" />
      <rect x="5" y="11" width="6" height="2" fill="#2A1021" />
      <rect x="7" y="13" width="2" height="1" fill="#2A1021" />

      {/* Highlight pixel sheen top-left */}
      <rect x="4" y="3" width="2" height="1" fill="#FECDD3" />
      <rect x="4" y="4" width="1" height="2" fill="#FDA4AF" />

      {/* Center pixel crack / bolt */}
      <rect x="8" y="3" width="2" height="1" fill="#FFE4E6" />
      <rect x="7" y="4" width="2" height="2" fill="#FDA4AF" />
      <rect x="6" y="6" width="4" height="1" fill="#FFF1F2" />
      <rect x="8" y="7" width="2" height="2" fill="#FB7185" />
      <rect x="7" y="9" width="2" height="2" fill="#F43F5E" />
      <rect x="7" y="11" width="1" height="1" fill="#FDA4AF" />
    </svg>
  );
}

/**
 * Pixel-arcade 16x16 warning triangle icon for Stealer Logs (matching OathNet style).
 */
export function PixelStealerIcon({ className = 'w-5 h-5' }: PixelIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Outer pixel triangle */}
      <rect x="7" y="1" width="2" height="1" fill="#FDE68A" />
      <rect x="6" y="2" width="1" height="2" fill="#FBBF24" />
      <rect x="9" y="2" width="1" height="2" fill="#FBBF24" />
      <rect x="5" y="4" width="1" height="2" fill="#FBBF24" />
      <rect x="10" y="4" width="1" height="2" fill="#F59E0B" />
      <rect x="4" y="6" width="1" height="2" fill="#F59E0B" />
      <rect x="11" y="6" width="1" height="2" fill="#F59E0B" />
      <rect x="3" y="8" width="1" height="2" fill="#F59E0B" />
      <rect x="12" y="8" width="1" height="2" fill="#D97706" />
      <rect x="2" y="10" width="1" height="2" fill="#F59E0B" />
      <rect x="13" y="10" width="1" height="2" fill="#D97706" />
      <rect x="1" y="12" width="1" height="2" fill="#D97706" />
      <rect x="14" y="12" width="1" height="2" fill="#B45309" />
      <rect x="2" y="13" width="12" height="1" fill="#D97706" />

      {/* Dark amber inner triangle */}
      <rect x="7" y="2" width="2" height="2" fill="#2A1B07" />
      <rect x="6" y="4" width="4" height="2" fill="#2A1B07" />
      <rect x="5" y="6" width="6" height="2" fill="#2A1B07" />
      <rect x="4" y="8" width="8" height="2" fill="#2A1B07" />
      <rect x="3" y="10" width="10" height="2" fill="#2A1B07" />
      <rect x="2" y="12" width="12" height="1" fill="#2A1B07" />

      {/* Bright pixel exclamation mark */}
      <rect x="7" y="5" width="2" height="4" fill="#FEF3C7" />
      <rect x="7" y="9" width="2" height="1" fill="#FBBF24" />
      <rect x="7" y="11" width="2" height="1" fill="#FEF3C7" />
    </svg>
  );
}

/**
 * Pixel-arcade 16x16 directory/phonebook icon for Catálogo de Hosts (matching OathNet style).
 */
export function PixelPhonebookIcon({ className = 'w-5 h-5' }: PixelIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Book spine binding tabs */}
      <rect x="1" y="3" width="2" height="2" fill="#A7F3D0" />
      <rect x="1" y="7" width="2" height="2" fill="#6EE7B7" />
      <rect x="1" y="11" width="2" height="2" fill="#34D399" />

      {/* Outer cover frame */}
      <rect x="3" y="1" width="11" height="1" fill="#D1FAE5" />
      <rect x="3" y="14" width="11" height="1" fill="#34D399" />
      <rect x="3" y="2" width="1" height="12" fill="#6EE7B7" />
      <rect x="14" y="2" width="1" height="12" fill="#10B981" />

      {/* Inner slate/emerald body */}
      <rect x="4" y="2" width="10" height="12" fill="#0D231C" />
      <rect x="5" y="2" width="1" height="12" fill="#133328" />

      {/* Pixel contact silhouette & directory lines */}
      <rect x="8" y="4" width="2" height="2" fill="#ECFDF5" />
      <rect x="7" y="7" width="4" height="2" fill="#6EE7B7" />
      <rect x="7" y="10" width="5" height="1" fill="#A7F3D0" />
      <rect x="7" y="12" width="4" height="1" fill="#34D399" />
    </svg>
  );
}
