// Allow CSS custom properties (e.g. `style={{ "--gap": "4px" }}`) in React inline styles.
import "react";

declare module "react" {
  interface CSSProperties {
    // Interface merging needs an index signature; a Record type cannot merge.
    // oxlint-disable-next-line typescript/consistent-indexed-object-style
    [key: `--${string}`]: string | number | undefined;
  }
}
