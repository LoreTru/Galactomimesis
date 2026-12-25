# Galactomimesis

Current version: 0.11

**A 3D view of where you are looking in the Milky Way.**

Galactomimesis is a lightweight, browser-based 3D visualizer for amateur astronomers. It represents the Milky Way, the Earth and chosen deep-sky objects in a common galactic reference frame, making it possible to visualize the direction of observation from Earth and the position of an object within the Galaxy.

While a planetarium shows **where an object is in the sky**, Galactomimesis shows **where you are looking in the Galaxy**.

Besides the structure of the Galaxy, the view can show two coordinate grids centred on the Earth (the galactic one and a terrestrial latitude/longitude one, oriented for a date and time you choose), your own observing place with its horizon, and the point of the Earth where the Sun is at the zenith. This gives a quick visual idea of whether an object is above your horizon and whether the Sun lies in the same direction as the object.

The application is entirely client-side and requires no installation or backend. It is built with HTML, CSS and JavaScript, using Three.js for 3D rendering. Objects can be selected directly or passed through the URL query string, allowing specific views to be shared easily.

The Galactic structure is a simplified visual model based on astronomical literature. It is intended for spatial visualization and didactic use, not as a precise reconstruction of the Milky Way.

**Developed as part of Sicut Hipparchus Project** 
[ITA] https://sicuthipparchus.wordpress.com/ 

# Usage

1) Simply go to Galactomimesis and choose one or more objects from the list. Each object will have a random colour. Press "Apply" to set, or "Reset" to clear. Use the "hamburger" button to collapse the search-box. The info-panel is also collapsible pressing the "-" / "i" button.

2) Go directly to an object using the "id" parameter: https://loretru.github.io/Galactomimesis?id=m42. 
Look at the catalog.json file to find objects. 
Please note: this overrides 1).

4) Create your custom object using the https://loretru.github.io/Galactomimesis/coordconv.html utility page. A querystring with the following parameters will be created:
- "ra" = right ascension (decimal degrees)
- "dec" = declination (decimal degrees)
- "dist" = distance (light years)
- "name" = a custom name (no spaces, escaped string).
Please note: this overrides 1) and 2).

5) Coordinate grids. The control panel has a menu with two independent grids around the Earth: the galactic one (l, b; green) and the terrestrial one (the Earth's latitude and longitude projected on the sky; pink). You can show both, only one, or none. The terrestrial grid is drawn at half the radius (50%) of the galactic one. It is oriented for the date and time in the text box (prefilled with your local time, editable; Earth rotation and precession, no nutation; checked for 1900-2100). It is not updated continuously: use "Adesso" ("now") or reload the page.

6) Your place and the Sun (v0.11). Type your latitude and longitude (decimal degrees, North and East positive, geodetic as in GPS and maps) in the two boxes under the date. A white marker shows the zenith of your place on the terrestrial grid, with a white circle at 90 degrees from it: your geometric horizon (no refraction, no terrain). An object on the same side of the circle as your marker is above your horizon. A yellow marker shows the sub-solar point, where the Sun is exactly at the zenith at that instant; when the Sun marker lies on the line from the Earth to an object, the Sun is in the same direction as that object in the sky. Markers and circle belong to the terrestrial grid and disappear with it. Your place is remembered only in this browser (localStorage); it is never put in the page address and never sent anywhere.

# Accuracy and limits

- The terrestrial grid uses the Earth's rotation (GMST, IAU 2006) and precession (IAU 2006); nutation, polar motion and UT1-UTC are neglected. Its orientation agrees with the full IAU 2006/2000A model (ERFA, with UT1-UTC and polar motion from IERS tables where available, 1973-2027) to within 22.6 arcseconds over 1900-2100; before 1962 this checks the formulas, not the real rotation of the Earth. Outside 1900-2100 the page shows a warning.
- The Sun is a low-precision geometric position. Over 1900-2100 it differs from the ERFA ephemeris by at most 35.4 arcseconds; aberration and nutation are not included.
- The horizon is geometric: no atmospheric refraction, no terrain, no twilight. Latitude is geodetic (as in GPS and maps).
- Checked with Chromium (software rendering) only; other browsers and real devices have not been tested.
