# Project Arcade

The home fills the viewport with a nearly level view into the prize bed. Five spheres open the three projects, the Gotham Club preview and a standalone About page. The volleyball opens a short personal note. The welcome screen explains how to open a project. Entering the arcade starts the drop. A returning visitor sees the settled machine. Aim with the pointer or keyboard arrows, click or press Space to grab, and drag or tap directly on touchscreens.

Three.js renders the prize bed and a steel claw with three hinged blades, rubber pads and an extensible power lead. A purple frosted-glass backdrop with a fine square mesh follows the F09 material study. The smoked resin spheres reveal a tinted inner core that lights up on hover or keyboard aim. Prize spacing is capped on ultrawide screens and ball count grows with the chamber. The prize bed settles before the first frame. The claw stays parked until the dropping prizes clear the approach.

The five project prizes use spherical colliders and curved prints. On touchscreens the prize under the finger glows as the claw follows the drag. A drag that starts on the claw holds a consistent depth while the claw follows the finger vertically and horizontally. On release, the winch aligns to the selected prize and grabs it. A touch elsewhere aims the machine, and a tap on a prize starts a grab.

The winch pays out and retracts the load wire with limited acceleration. Cannon-es applies cable tension at the top eyelet. The hinged jaws displace loose balls and close to the prize's width. The first impact triggers a damped squash and rebound, and the jaws compress the prize slightly during the lift. An off-center grip transfers the prize's weight to the cable, allowing it to swing as it rises. The renderer idles after the carriage and claw have settled.

A project cover grows from the lifted prize before navigation. Browsers with cross-document view transitions carry the cover into the case hero. The home clears pointer, grip and transition state on navigation. Case pages use orange, green and red tones from their project artwork. The Design decisions chapter combines the original descriptions and images in a single interactive gallery, and the reading controls link to all projects.

The CSS fallback keeps the same navigation for devices without WebGL. Reduced-motion visitors use this fallback and go directly to the selected prize. The font licences are in media/fonts. E-Cargo, Uninorte and Gotham Club use marks supplied by Jaime. Three.js and Cannon-es are bundled locally with their MIT licences.

The site review used [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop) and [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill). The prize bed is matte and the resin prizes carry the colour and detail. The Work menu provides direct access to the three case studies. Case introductions identify the audience, the task and Jaime's contribution. Results describe the design changes and distinguish team feedback or user testing from measured outcomes.

English pages live at the site root and Spanish pages under `es/`. Both languages use the same images, styles, and arcade code. Keep the paired HTML pages in sync when changing case copy. The language switch opens the equivalent page and preserves its current query and section anchor.
