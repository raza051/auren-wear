# AUREN WEAR V2 design system

Obsidian #080808 and graphite #161616 dominate the storefront. The manifesto uses ivory #F4F1EA as a print-style interruption. Electric lime #D7FF00 is reserved for calls to action, active states, garment hotspots, and campaign linework. The admin palette and components are separate.

The storefront navbar includes a Light and Dark mode switch. Dark is the default. Light mode uses warm white surfaces, charcoal typography, and an olive accent for small text and controls. The campaign hero and preloader use their cinematic palette in either mode. The storefront saves its own theme preference across visits.

Three typographic registers distinguish the campaign from the shop. Barlow Condensed and extended Space Grotesk form the layered cover headline. Tight Georgia headings and monospace labels support the editorial features. Space Grotesk controls the functional interfaces and the conventional shop grid.

The hero stacks a photographic environment, outline lettering, SVG linework, a separated figure, and solid foreground type. GSAP schedules the wall at 0–300 ms, the foreground model at 300–700 ms, the overlapping title from 500–1100 ms, and the controls from 900–1400 ms. Pointer drift, scroll depth, and the entrance use independent wrappers. The text remains real HTML.

The latest drop uses three deliberately uneven image sizes, each linked to the same catalogue and cart state. The garment study uses alpha images for its currently supported demo colorways, with separate wrappers for scroll scale, pointer tilt, and image crossfades. Hotspots and specification tabs share one state. Collection card layouts vary by photographic composition, and the manifesto uses an ivory spread with an overlapping image reveal.

The GSAP collection rail pins only on desktop with full motion enabled. A stable outer React node contains the element managed by ScrollTrigger. On mobile and with reduced motion, the rail uses native horizontal scrolling. The storefront allows standard anchor navigation and uses native dialogs for menu, search, and cart.

Motion adapts selected patterns from [React Bits](https://github.com/DavidHDev/react-bits), [Magic UI](https://magicui.design/docs/components/marquee), and [Aceternity UI](https://ui.aceternity.com/components/following-pointer). The implementations use the project’s existing GSAP, Motion, and CSS dependencies. The responsive art inventory is in [ASSET_REQUIREMENTS.md](../ASSET_REQUIREMENTS.md).
