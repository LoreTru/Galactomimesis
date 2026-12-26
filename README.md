# Galactomimesis

Current version: 0.13

**A 3D view of where you are looking in the Milky Way.**

Galactomimesis is a lightweight, browser-based 3D visualizer for amateur astronomers. It represents the Milky Way, the Earth and chosen deep-sky objects in a common galactic reference frame, making it possible to visualize the direction of observation from Earth and the position of an object within the Galaxy.

While a planetarium shows **where an object is in the sky**, Galactomimesis shows **where you are looking in the Galaxy**.

Besides the structure of the Galaxy, the view can show two coordinate grids centred on the Earth (the galactic one and a terrestrial latitude/longitude one, oriented for a date and time you choose), your own observing place with its horizon, the point of the Earth where the Sun is at the zenith, and the day/night terminator. This gives a quick visual idea of whether an object is above your horizon, whether the Sun lies in the same direction as the object and which side of the Earth is in night.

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

5) Coordinate grids and what to show (v0.13: four independent switches). In the control panel, four buttons (Italian labels, as in the rest of the page) turn on and off, each on its own: **Galattica** (green) is the galactic coordinate grid (l, b) around the Earth; **Terrestre** (pink) is the terrestrial grid (the Earth's latitude and longitude projected on the sky); **Luogo** (white) is your place and its horizon circle; **Sole** (yellow) is the Sun and the terminator (see 6). All four are on at the start; any combination is possible, and they are not reset by "Apply" or "Reset". The terrestrial grid, the place and the Sun are drawn on the same sphere, at half the radius (50%) of the galactic one. The grid is oriented for the date and time in the text box (prefilled with your local time, editable; Earth rotation and precession, no nutation; checked for 1900-2100). It is not updated continuously: use "Adesso" ("now") or reload the page. The pivot (Earth or Galactic Centre) and the grid scale are on one row; the latitude and longitude boxes and the date and time box are in a collapsible section ("Luogo e istante"), which starts closed on low screens to leave room for the object list. On a phone held sideways the panel uses two columns.

6) Your place, the Sun and the terminator (v0.11; terminator added in v0.12). Type your latitude and longitude (decimal degrees, North and East positive, geodetic as in GPS and maps) in the two boxes of the "Luogo e istante" section (above the date). A white marker shows the zenith of your place on the terrestrial grid, with a white circle at 90 degrees from it: your geometric horizon (no refraction, no terrain). An object on the same side of the circle as your marker is above your horizon. A yellow marker shows the sub-solar point, where the Sun is exactly at the zenith at that instant; when the Sun marker lies on the line from the Earth to an object, the Sun is in the same direction as that object in the sky. A pale yellow circle, also at 90 degrees from the Sun marker, is the day/night terminator: the points of the terrestrial grid where the centre of the Sun is on the geometric horizon. The side of the circle opposite the Sun marker is night (Sun below the horizon, twilight included), so a place whose marker is on that side is in night. The terminator does not depend on your place: it moves only with the date and time. Since v0.13 the place and its circle (button **Luogo**) and the Sun and the terminator (button **Sole**) are switched on and off independently of the terrestrial grid: they stay visible if only the grid is turned off, and vice versa. A place typed while **Luogo** is off appears when it is turned on. Your place is remembered only in this browser (localStorage); it is never put in the page address and never sent anywhere.

# Accuracy and limits

## Terrestrial grid, Sun and horizon

- The terrestrial grid uses the Earth's rotation (GMST, IAU 2006) and precession (IAU 2006); nutation, polar motion and UT1-UTC are neglected. Its orientation agrees with the full IAU 2006/2000A model (ERFA, with UT1-UTC and polar motion from IERS tables where available, 1973-2027) to within 22.6 arcseconds over 1900-2100; before 1962 this checks the formulas, not the real rotation of the Earth. Outside 1900-2100 the page shows a warning.
- The Sun is a low-precision geometric position. Over 1900-2100 it differs from the ERFA ephemeris by at most 35.4 arcseconds; aberration and nutation are not included.
- The horizon is geometric: no atmospheric refraction, no terrain, no twilight. Latitude is geodetic (as in GPS and maps).
- The terminator (v0.12) is the great circle at 90 degrees from the sub-solar point, i.e. the set of places where the centre of the Sun is on the geometric horizon: no solar disc radius, no refraction, no twilight bands, and the same low-precision Sun as above. In a test of eight cases (six distinct instants: five in 2026 and one in 1950), the Sun altitude computed with ERFA at the drawn vertices was at most 43.8 arcseconds in absolute value. On 40,000 random places, the day/night side agreed with the sign of the ERFA Sun altitude for all 39,917 places farther than 0.1 degrees from the circle; the 4 disagreements were places within 26 arcseconds of it.

## The drawn Milky Way

The Galaxy in the widget is a **schematic, procedurally generated drawing**, not a reconstruction from survey data: the spiral arms are 3,600 random points scattered along four analytic curves, and the central bar is a smooth ellipsoid with 1,600 random points inside it. It is meant to show the orientation and scale of the main structures relative to the Sun and the Galactic Centre, not the real distribution of stars, gas or dust. Numbers in square brackets refer to the References at the end; "design choice" marks a value that is the project's own and not taken from a paper.

- **Sun-Centre distance.** The Sun is at R0 = 26,670 ly = 8.177 kpc from the Galactic Centre, on the mid-plane of a flat disc (no warp, no flare). Published values differ slightly: GRAVITY measured 8.178 ± 0.013 (stat.) ± 0.022 (sys.) kpc [7] and, later, 8.275 ± 0.009 (stat.) ± 0.033 (sys.) kpc [8]; Reid et al. fitted 8.15 ± 0.15 kpc [1]; a compilation of estimates recommends 8.1 ± 0.1 kpc [9]; Vallée's arm model uses 8 kpc [2]. The Centre is drawn at l = 0°, b = 0° (the origin of galactic coordinates), which differs from the position of Sgr A* by 0.07° (about 34 ly at the Sun's distance).
- **Spiral arms: construction.** Four logarithmic spirals with one common pitch angle of 12° (design choice), 90° apart in azimuth, from 3 to 13 kpc from the Centre (about 1.1 turns). The idea of four arms 90° apart follows Vallée [2], whose model uses a 13° pitch angle and R0 = 8 kpc. Reid et al. [1] also find a four-arm spiral, but fit a separate pitch angle for each arm, with a "kink" (a change of pitch) in each, and obtain values between about -4° and 20° (their Table 2); they also describe extra arm segments and spurs. The real arms are therefore neither identical, nor of equal length, nor of a single pitch angle. Each drawn point is randomly displaced (±7° in azimuth, ±7.5% in radius, and ±2% of the radius vertically, i.e. ±160 pc at 8 kpc) only to give the arms some visual thickness; these are not measured widths or scale heights.
- **Spiral arms: tangent directions.** The directions in which the line of sight is tangent to an arm agree with the observed ones to within 4.3°:

  | Arm named in the widget | Model tangents (l) | Reid et al. 2019 [1] | Vallée 2017 [2] |
  |---|---|---|---|
  | Scutum-Centaurus | +31.9°, 310.4° | Sct-Cen 306.1° | Scutum ≈ 31°, Crux-Centaurus ≈ 310° |
  | Norma | 324.9° | Norma 327.5° | Norma ≈ 329° |
  | Sagittario (Sagittarius-Carina) | +52.9°, 284.8° | Sgr-Car 285.6° | Sagittarius ≈ 50°, Carina ≈ 284° |
  | Perseo (Perseus) | none; label placed at l = 180°, r = 10.2 kpc | no tangent listed | origin at 337°-340° (not a tangent) |

  Limits of this comparison: (1) the arm names were assigned after the geometry was fixed (the azimuthal offset of 29.61° was inherited from an earlier version, and in version 0.8 each arm was named after the observed arm it matches best), so the agreement is a consistency check, not a fit and not an independent validation; (2) in the fourth quadrant the tangents of [1] are partly set by prior directions (±2°) used where few parallaxes exist; (3) the references use different values of R0 (8.15 and 8 kpc), and a tangent longitude depends on R0; (4) Perseus has no tangent in [1], so it is identified only by its radius at the anticentre (10.2 kpc in the model, against about 10.1 kpc obtained in the project's review from the spiral fitted by Reid et al., a figure that was not re-checked at source): it is the weakest of the four identifications. Nothing is drawn for the Local arm, an isolated segment between Sagittarius and Perseus about 6 kpc long and 1 kpc wide [1, 6] (Vallée [2] calls it a local armlet or spur), nor for the 3-kpc arms or the Outer arm of [1].
- **Winding direction.** The arms wind counter-clockwise outward as seen from the North Galactic Pole, that is, as trailing arms of a Galaxy that rotates clockwise from that viewpoint. This is the same sense as in the parametrisation of Reid et al. [1] (azimuth measured in the direction of Galactic rotation; for a positive pitch angle the radius shrinks as the azimuth grows), and [6] states the clockwise rotation and describes the Norma and Scutum arms as winding counter-clockwise; [6] does not discuss whether the arms are trailing. The sense was also cross-checked in the project against popular-science sources and a physical argument (rotation, trailing arms, differential rotation); [10] and [11] were consulted for it in earlier work and were not re-read for this section.
- **Central bar.** One smooth ellipsoid centred on the Galactic Centre, in the galactic plane, with semi-axes 5 : 2 : 1.5 kpc (ratio 1 : 0.4 : 0.3) and a small spherical nucleus of 0.6 kpc radius (design choice). Its long axis is at 27° to the Sun-Centre line, with the near end towards positive galactic longitudes. The orientation agrees with the literature: (27 ± 2)° for the bar-bulge [3], inside the 20°-30° range quoted by [6], with the near end at positive longitude [5, 6]. The size and shape, instead, are a **composite** whose numbers come from different structures: the 27° angle is that of the boxy/peanut bulge-bar [3]; the 5 kpc half-length is that of the long bar, 5.0 ± 0.2 kpc, whose angle is quoted as 28°-33° [4]; the 1 : 0.4 : 0.3 ratios are quoted for the bulge-bar [5], which is only about 3.1-3.5 kpc across [5]. The long bar is described as much flatter (about 1 : 0.15 : 0.03, 4-4.5 kpc long, at about 45°) and may be an artefact of spiral features at the end of the bar [5]; Vallée describes a bulge bar of about 2.1 kpc radius at 20°-25°, a long bar of about 4.2 kpc at about 40°, and a nuclear bar [2]. The drawn ellipsoid is therefore thicker than a real long bar and longer than the real bulge-bar: a visual compromise. The boxy/peanut shape and the X-structure of the bulge [3, 4] are not drawn.
- **Not drawn.** Stellar, gas and dust density; the thick disc, the halo and a separate bulge; the warp and flare of the disc; the Sun's small height above the mid-plane; the uncertainty of every reference value quoted above.

## Browsers

- Checked with Chromium (software rendering) only; other browsers and real devices have not been tested.

# References

Reference values were taken from the text of each paper through automatic summaries, not by reading the PDFs by hand: check an exact number against the paper before reusing it. "Read" says which part of each paper was seen.

1. Reid, M. J., Menten, K. M., Brunthaler, A., et al. 2019, ApJ 885, 131. [doi:10.3847/1538-4357/ab4a11](https://doi.org/10.3847/1538-4357/ab4a11) ([arXiv:1910.03357](https://arxiv.org/abs/1910.03357)). *Read:* main text and Tables 1-2 (R0, arm pitch angles and tangents, fitting formula, Local arm).
2. Vallée, J. P. 2017, Astronomical Review 13, 113. [doi:10.1080/21672857.2017.1379459](https://doi.org/10.1080/21672857.2017.1379459) ([arXiv:1711.05228](https://arxiv.org/abs/1711.05228)). *Read:* body text (arm model, tangents, Local arm, bars); tables not seen.
3. Wegg, C. & Gerhard, O. 2013, MNRAS 435, 1874. [doi:10.1093/mnras/stt1376](https://doi.org/10.1093/mnras/stt1376) ([arXiv:1308.0593](https://arxiv.org/abs/1308.0593)). *Read:* abstract, introduction and part of the methods (bar angle); results not seen.
4. Wegg, C., Gerhard, O. & Portail, M. 2015, MNRAS 450, 4050. [doi:10.1093/mnras/stv745](https://doi.org/10.1093/mnras/stv745) ([arXiv:1504.01401](https://arxiv.org/abs/1504.01401)). *Read:* abstract only (long-bar half-length and angle, bulge-bar relation).
5. Gonzalez, O. A. & Gadotti, D. A. 2016, Astrophysics and Space Science Library 418, 199. [doi:10.1007/978-3-319-19378-6_9](https://doi.org/10.1007/978-3-319-19378-6_9) ([arXiv:1503.07252](https://arxiv.org/abs/1503.07252)). *Read:* text up to the concluding remarks (bar angle and ratios, long bar, near end).
6. Shen, J. & Zheng, X.-W. 2020, Research in Astronomy and Astrophysics 20, 159. [doi:10.1088/1674-4527/20/10/159](https://doi.org/10.1088/1674-4527/20/10/159) ([arXiv:2012.10130](https://arxiv.org/abs/2012.10130)). *Read:* sections 1-4 (bar parameters, rotation, Local arm).
7. GRAVITY Collaboration (Abuter, R., et al.) 2019, A&A 625, L10. [doi:10.1051/0004-6361/201935656](https://doi.org/10.1051/0004-6361/201935656) ([arXiv:1904.05721](https://arxiv.org/abs/1904.05721)). *Read:* abstract (R0).
8. GRAVITY Collaboration (Abuter, R., et al.) 2021, A&A 647, A59. [doi:10.1051/0004-6361/202040208](https://doi.org/10.1051/0004-6361/202040208) ([arXiv:2101.12098](https://arxiv.org/abs/2101.12098)). *Read:* Section 5.1 (R0).
9. Bobylev, V. V. & Bajkova, A. T. 2021, Astronomy Reports 65, 498. [doi:10.1134/S1063772921070015](https://doi.org/10.1134/S1063772921070015) ([arXiv:2105.08562](https://arxiv.org/abs/2105.08562)). *Read:* abstract (recommended R0).

Consulted in earlier phases of the project and not re-read for this section:

10. Hunt, J. A. S. & Vasiliev, E. 2025, New Astronomy Reviews 100, 101721. [doi:10.1016/j.newar.2024.101721](https://doi.org/10.1016/j.newar.2024.101721) ([arXiv:2501.04075](https://arxiv.org/abs/2501.04075)). Used for the sense of Galactic rotation; its abstract does not cover it.
11. Athanassoula, E., Romero-Gómez, M., Bosma, A. & Masdemont, J. J. 2009, MNRAS 400, 1706. [doi:10.1111/j.1365-2966.2009.15583.x](https://doi.org/10.1111/j.1365-2966.2009.15583.x) ([arXiv:0910.0757](https://arxiv.org/abs/0910.0757)). Used for trailing spiral arms; its abstract refers to barred galaxies in general, not to the Milky Way.
