# Project Arcade

The home fills the viewport with a nearly level view into the prize bed. Four cubes link to the three projects and About me. The header opens the profile or contact dialog. Aim with the pointer, drag on touch, or use the keyboard arrows. Click, tap a cube, or press Space to grab.

Three.js renders the prize bed and a steel claw with three hinged blades, rubber pads and an extensible power lead. The satin metal cubes use colours from the case studies and monochrome marks printed above the names. A duck and a plush bunny sit among the balls. The floor and retaining walls exist only as collision bodies. The prize bed settles before the first frame, and the four cubes fall onto it on entry.

The winch pays out and retracts the load wire with limited acceleration. Cannon-es applies cable tension at the top eyelet. The hinged jaws displace loose balls and close to the cube's width. An off-center grip transfers the cube's weight to the cable, allowing the load to swing as it rises. The renderer idles after the carriage and claw have settled.

The CSS fallback keeps the same navigation for devices without WebGL. Reduced-motion visitors use this fallback and go directly to the selected project. The font licences are in media/fonts. The three marks come from e-cargo__04.jpg, backoffice__02.jpg and uninorte__banner.jpg. Three.js and Cannon-es are bundled locally with their MIT licences.
