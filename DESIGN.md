# Project Arcade

The home is a single-screen view from inside a claw machine. Four colour-coded cubes contain three case studies and About me. The profile opens within the machine and includes the contact links.

Three.js renders the cabinet with a shadow-casting spotlight, reflected environment light, rounded plastic cubes, brushed steel and generated surface textures. Cannon-es resolves gravity, friction and collisions for the cubes and balls. The claw hangs from a distance constraint and couples to a caught cube through two point-to-point constraints. The guide applies force to move the claw with damping. The rendering loop sleeps while the cabinet is idle or the document is hidden.

The CSS cabinet and its direct project links support devices without WebGL. Visitors who prefer reduced motion use this version and enter the selected case directly. Pointer, touch, keyboard and onscreen controls all use the same aiming area.

The logos are cropped from the existing case-study artwork. E-Cargo comes from e-cargo__04.jpg, Gasdata from backoffice__02.jpg, and Universidad del Norte from uninorte__banner.jpg. Three.js and Cannon-es are bundled locally with their MIT licences under js/vendor. Serve the directory over HTTP to run the WebGL version.
