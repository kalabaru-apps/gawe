# Gawe

Offline-first toolbox for developers, students, and office work — 210 browser tools, no sign-up, no server round-trip. Everything runs client-side; your data never leaves the browser (installable as a PWA, works without a network connection once loaded).

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/new/template?template=https://github.com/kalabaru-apps/gawe)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/kalabaru-apps/gawe)

## Tools

210 tools in 10 categories. Everything runs in the browser; the table below is generated from [`src/config/tools.ts`](./src/config/tools.ts).

### Encoding & Formatting

| Tool | Description |
| --- | --- |
| JSON Formatter | Format, validate, and explore JSON as a collapsible tree |
| Data Converter | Convert between JSON, YAML, TOML, CSV, and XML |
| Base64 | Encode and decode text, files, and images to/from Base64 |
| URL & HTML Encode | URL encode/decode and HTML entity encode/decode |
| SQL Formatter | Format and minify SQL queries with keyword highlighting and indentation |
| Schema Generator | Generate TypeScript interfaces, Zod schemas, and JSON Schema from CSV or JSON |
| CSV / Excel Merger | Merge multiple CSV files with matching columns into one download |
| Code Beautifier | Beautify and minify SQL, JavaScript, CSS, and HTML |
| Case Converter | Convert text between camelCase, snake_case, kebab-case, and more |
| Line Tools | Sort, deduplicate, reverse, and trim lines of text |
| String Tools | Slugify, escape, and unescape strings (JSON, SQL, regex) |
| Morse Code | Encode text to Morse code and decode Morse back to text |

### Crypto & Security

| Tool | Description |
| --- | --- |
| Hash Generator | Generate MD5, SHA-1, SHA-256, SHA-512, and HMAC hashes |
| Password Generator | Generate secure passwords with entropy and strength meter |
| Bcrypt | Hash and verify passwords with bcrypt |
| AES Encrypt/Decrypt | Encrypt and decrypt text with AES |
| JWT Decoder | Decode and inspect JWT tokens : header, payload, expiry |
| UUID / ULID Generator | Generate UUIDs (v1, v4, v5) and ULIDs |
| TOTP / 2FA Generator | Generate time-based one-time passwords for 2FA for testing and app development purposes. |
| QR Code | Generate QR codes and read them via camera or image upload |

### Developer Utilities

| Tool | Description |
| --- | --- |
| Regex Tester | Test regular expressions with live highlighting and explanation |
| Cron Builder | Build and parse cron expressions with human-readable output |
| Timestamp Converter | Convert Unix timestamps to human dates and back |
| Number Base Converter | Convert numbers between binary, octal, decimal, and hex |
| Color Converter | Convert colors between HEX, RGB, HSL with contrast checker |
| Fake Data Generator | Generate mock names, emails, addresses, and JSON rows |
| Text Diff | Compare two text blocks or files side-by-side |
| Markdown ↔ HTML | Convert Markdown to HTML and back with live preview |
| Lorem Ipsum | Generate lorem ipsum placeholder text by words, sentences, or paragraphs |
| HTTP Reference | HTTP status codes and MIME types quick reference |
| Markdown Editor | Offline markdown editor : open, edit, and save .md files from your local disk |
| cURL to Code | Convert cURL commands to JavaScript fetch, Axios, Python, Go, and PHP code |
| API Tester | Test HTTP endpoints and webhooks locally — method, headers, body, response viewer |
| Protobuf & Hex Inspector | Decode protobuf payloads from hex, Base64, or a file — with a synced hex dump and optional .proto schema |
| KTP Mock Generator | Generate fake Indonesian KTP data with structurally valid NIKs for QA and staging tests |
| Subnet Calculator | IPv4 network, broadcast, netmask, wildcard, and usable host range from CIDR or a netmask |
| Linux Permissions | Convert chmod octal modes to rwx notation and back, with a checkbox grid |

### Image Tools

| Tool | Description |
| --- | --- |
| Image Converter | Convert images between PNG, JPG, WebP, and AVIF formats |
| Image Resize | Resize, crop, and compress images in the browser |
| SVG Tools | Optimize SVGs and generate favicons from SVG or image |
| Image → Base64 | Convert images to Base64 data URIs for embedding in CSS or HTML |
| EXIF Remover | Strip EXIF metadata (GPS, camera, dates) from JPEG, PNG, and HEIC/HEVC images before sharing |
| Photo Editor | Crop, rotate, straighten and tune colours of a photo, then export. |
| Background Remover | Remove plain backgrounds by colour, then fix edges with a brush. Not AI. |
| Collage & Before/After Maker | Arrange 1-9 photos in a grid or before/after split and export one image. |
| Grid Splitter & Carousel Slicer | Slice an image into grid tiles or carousel slides, numbered for posting, as ZIP. |
| Passport & ID Photo Maker | Crop to passport/ID size at exact pixels, with print sheets for 4x6, A4 and 10x15. |
| Compress to Exact File Size | Compress images to under a target size (KB/MB) with the least quality loss. |
| Favicon & App Icon Pack | Make favicon.ico, PNGs, manifest and HTML tags from one image, as a ZIP. |
| Image Upscaler & Sharpener | Enlarge 2-4x with Lanczos resampling and sharpening. Not AI: it cannot invent detail. |
| Document Scanner | Straighten a photographed page or whiteboard by its four corners, then clean it up. |
| Color Grader & LUT Export | Grade a photo with sliders and looks, and export the look as a .cube LUT. |
| Image Annotator | Annotate and mark up screenshots and images |
| Watermark Studio | Stamp tiled or corner text watermarks on photos, locally |
| Photo Privacy Blur & Pixelate | Redact faces, plates, or text by drawing pixelate or black boxes over a photo |
| Circular Avatar Cropper | Frame a portrait in a circle with zoom and pan, then export a transparent PNG avatar |
| Visual Image Diff | Compare two images pixel by pixel, highlight changes, and report difference metrics |
| RGB Histogram | Show the red, green, blue, and brightness distribution of an image to spot clipping and exposure issues |
| Dither Lab | Dither photos into a few gray steps with Floyd–Steinberg, Bayer, or threshold |
| Batch File & EXIF Renamer | Rename many files with rules and EXIF tokens, download as a ZIP with a map |

### PDF Tools

| Tool | Description |
| --- | --- |
| PDF ↔ Images | Convert PDF pages to images or combine images into a PDF |
| PDF Formatting | Split, merge, and rotate PDF pages — fully offline |
| PDF Sign | Draw, type, or upload a signature and place it on your PDF — fully offline |
| PDF Compress | Shrink a PDF by compressing the pictures inside it — fully offline |
| PDF Redaction & Metadata Sanitizer | Permanently strip PDF metadata and burn opaque redaction boxes, offline. |
| PDF Fillable Form Builder & Filler | Fill AcroForm fields, add text, checkbox or dropdown fields, and flatten the PDF. |
| PDF Digital Signature Inspector | Check who signed a PDF and whether it changed after signing. |
| PDF Compare (Side-by-Side & Word Diff) | Compare two PDF versions: word diff per page with side-by-side page images. |
| PDF Page Organizer | Reorder, rotate, duplicate or delete PDF pages visually, then save a new PDF. |
| PDF Watermark, Bates & Page Numbers | Add watermarks, headers, footers, page numbers and Bates stamps with live preview. |
| PDF N-Up & Booklet Printing | Print 2, 4, 6 or 9 pages per sheet, or build a fold-in-half booklet. |

### Document Tools

| Tool | Description |
| --- | --- |
| ATS Resume Builder | Single-column, ATS-safe resume with live preview, ATS check, print and .txt export. |
| ATS Resume vs Job Description Matcher | Score resume keyword coverage, missing JD skills, section hygiene and measurable results. |
| Cover Letter Builder & PDF Exporter | Draft cover letters in three tones and layouts with word count; print or save as PDF. |
| Invoice & Receipt Editor | Itemized invoices and receipts with tax, discount, PAID stamp, A4/Letter print. |
| CSV Mail Merge Studio | Merge CSV/TSV rows into letters, envelopes or plain text; print or download. |
| Certificate & Batch Diploma Studio | Design landscape certificates in 3 themes; batch-print from a CSV roster. |
| Email Signature HTML Generator | Build Gmail/Outlook-safe HTML email signatures with 4 layouts and one-click copy. |
| Markdown, ASCII, HTML & LaTeX Table Studio | Spreadsheet-style table editor that exports Markdown, ASCII box, HTML, LaTeX and CSV. |
| Markdown Slide Deck Studio | Write slides in Markdown, preview live, present fullscreen, print or export HTML. |
| Business Card & Badge Sheet | Design front/back cards or badges with a vCard QR and print crop-mark sheets. |
| ICS Calendar to Printable Planner | Turn .ics files into printable monthly wall calendars and weekly agendas. |

### Office Productivity

| Tool | Description |
| --- | --- |
| Pomodoro | Pomodoro timer and stopwatch for focused work sessions |
| Timezone Converter | Convert times across timezones and view a live world clock |
| Unit Converter | Convert length, weight, temperature, and data sizes |
| Date Calculator | Calculate days between dates and add/subtract business days |
| CSV Editor | View and edit CSV files as a lightweight spreadsheet |
| Word Counter | Count words, characters, sentences, and estimate reading time |
| Scratchpad | Local notes and quick to-do list, persisted in browser storage |
| Meeting Cost | Calculate the real cost of a meeting based on attendees and salaries |
| Pastebin | Local pastebin : save and retrieve text snippets by name |
| Task Tracker | Offline Kanban board : columns, cards, labels, checklists and due dates |
| Session Timer | Multi-timer stopwatch for tracking billable hours across projects |
| Text Cleaner | Fix broken text from PDFs and emails: title case, clean spacing, remove junk characters |
| Speech Timer | Estimate speaking time for scripts and presentations by word count and pace |
| Working Hours Calculator | Calculate total hours worked from start/end times with break deductions and overtime |
| Income Tax Calculator (PPh 21) | Calculate Indonesian income tax, BPJS Kesehatan, and BPJS Ketenagakerjaan from gross salary or take-home pay |
| VAT Calculator (PPN) | Calculate Indonesian VAT (PPN) on purchases, both inclusive and exclusive of tax |
| Loan Calculator | Fixed-rate loan monthly payment, total interest, and full amortization schedule |
| Bill Splitter | Add tip to a bill and split the total evenly between people |
| Random Picker | Draw one or more random options from a list, fair and offline |

### Visual & Design

| Tool | Description |
| --- | --- |
| CSS Generators | Generate CSS box-shadow and gradient values with live preview |
| Whiteboard | Freeform drawing and diagramming canvas |
| Mermaid Diagrams | Render Mermaid flowcharts and diagrams from text |
| Color Palette | Color wheel, palette generator, and harmony explorer |
| Screenshot Frame & Mockup | Pad a screenshot with a gradient background, rounded corners, and shadow, then export PNG |
| OG Card & Banner Generator | Compose social share cards with 6 templates, light or dark theme, a custom logo, and PNG or SVG export |
| Monogram Logo Maker | Create a letter monogram badge in a circle, square, rounded, or hexagon shape and export SVG |
| Color Ramp & Design Tokens | Generate a 50–900 shade scale from one color and export CSS variables, Tailwind v4 theme, or DTCG JSON |
| CSS Grid & Flexbox Builder | Build grid and flexbox layouts visually, then copy clean CSS and HTML. |
| Keyframe Animation & Easing Studio | Timeline keyframes, draggable easing curve, live preview, copyable @keyframes CSS. |
| Mesh Gradient Studio | Drag colour points to make mesh gradients. Copy CSS, download SVG or PNG. |
| Colorblind & Contrast Auditor | WCAG contrast matrix and colour-blindness simulation for palettes and images. |
| Type Scale & Font Pairing Lab | Modular type scale and system-font pairings, exported as CSS, Tailwind v4 or JSON. |
| Spirograph & Guilloche Studio | Layered spirograph, guilloche and seamless-tile curves with animated drawing; SVG/PNG |
| Voronoi & Delaunay Studio | Drag points, exact Voronoi cells, Delaunay, Lloyd relaxation, stained glass; SVG/PNG |
| L-System Botanical & Plotter Studio | Grow plants and fractals from rewrite rules; SVG layers per depth for pen plotters |
| Symmetry Mandala & Kaleidoscope Painter | Paint with N-fold mirrored strokes, neon glow and rainbow; vector SVG/PNG export |
| Lottie Player & Palette Tinter | Play Lottie JSON, recolour fills and strokes, export JSON, PNG frame or PNG ZIP. |
| GLSL Fragment Shader Studio | Write Shadertoy-style fragment shaders with sliders, presets and PNG snapshot. |
| Raster-to-SVG Vector Tracer | Trace logos and flat art into layered, colour-separated SVG paths. |
| Font Inspector & Subsetter | Preview, inspect and subset TTF/OTF/WOFF fonts, with @font-face CSS output |
| Aspect, DPI & Pixel Calculator | Aspect ratios, print pixel sizes, effective DPI, screen PPI and @2x/@3x sizes |
| Lo-Fi Wireframe Builder | Stack page blocks into a grayscale sketch; export SVG, PNG or HTML skeleton |
| ASCII Tree, Flow & Sequence | Turn outlines, step chains and chat logs into text diagrams |
| Flow Field Studio | Seeded curl-noise ribbon posters you can bend by dragging; export PNG or SVG. |
| String Art Weaver | Turn a photo or template into a nail-and-thread plan with a pin list. |
| Ebru Marbling Studio | Drop ink, rake it with a comb or swirl it; export PNG or SVG. |
| Flipbook GIF Animator | Draw frame by frame with onion skin; export GIF, spritesheet or ZIP. |
| SVG Studio | Inspect, recolor, edit and export one SVG as SVG, PNG or multi-size ICO |
| Bezier & Clip-Path Studio | Draw SVG paths, shape CSS clip-paths, tune cubic-bezier easing and linear() |
| SVG Waves, Peaks & Blobs | Seeded wave dividers, peak/zigzag/step edges and organic blobs as SVG, PNG or CSS |
| SVG Icon Pack Bundler | Clean many SVGs and export React, Vue, sprite and SVG files as one ZIP |
| CMYK Soft-Proof & Ink Coverage | Preview CMYK separations, print dullness and over-limit ink on any image |
| Print Bleed & Press Sheet Builder | Add bleed, crop marks and colour bars to artwork and export a true-size PDF |
| Styled QR Art Designer | Restyle QR codes with shapes, gradients and a centre badge, export SVG or PNG |
| Flowchart & Diagrammer | Drag shapes, connect with elbow or straight arrows, auto-layout, export SVG/PNG/JSON. |
| Floor Plan & Room Planner | Draw walls to scale, add doors, windows, furniture, read room areas in m2 or ft2. |
| Isometric & Perspective Sketch | Shaded isometric boxes, axis-snapped pen, one- and two-point perspective guides. |

### Education & Study

| Tool | Description |
| --- | --- |
| Quadratic Solver | Solve ax² + bx + c = 0 with step-by-step working |
| Matrix Calculator | Add, multiply, determinant, inverse, and transpose matrices |
| Scientific Calculator | Full scientific calculator with trig, log, and constants |
| Statistics Calculator | Mean, median, mode, variance, standard deviation and more |
| Molar Mass Calculator | Calculate molar mass from a chemical formula like H₂SO₄ |
| Physics Formula Solver | Solve physics formulas for GLBB, momentum, Ohm's law, and more |
| GPA Calculator | Calculate GPA / IPK using the Indonesian SKS credit system |
| Fraction Calculator | Add, subtract, multiply, and divide fractions with automatic reduction |
| Function Grapher | Plot up to 6 functions, parametric and polar curves; roots, peaks, crossings, trace. |
| Symbolic Calculus & Root Solver | Derivatives, integrals, limits, Taylor series and Newton/bisection/secant roots with plots. |
| ODE & Slope Field Lab | Slope fields, phase portraits and Euler/Heun/RK4 accuracy against exact solutions. |
| Linear Programming & Simplex Lab | Two-phase simplex with tableaus, shadow prices, exact fractions and a 2-variable region plot. |
| Distributions & Hypothesis Tests | Normal/t/chi2/F/binomial/Poisson probabilities, 8 hypothesis tests, confidence intervals |
| Curve Fitting & Regression | Fit linear, polynomial, exponential, logistic or custom models; R², residuals, AIC |
| A/B Test Calculator | Z-test, Bayesian P(B>A), expected loss and sample size for conversion experiments |
| Time Series Forecasting | Moving average, exponential smoothing, Holt-Winters with prediction bands and holdout |
| Bayes & Diagnostic Test Updater | Positive predictive value, likelihood ratios, sequential evidence and Beta-binomial updating |
| Chart & Graph Builder | Paste or load a table, get bar, line, area, scatter, pie, histogram or box charts as SVG/PNG. |
| CSV Pivot Table & Aggregator | Group a CSV by rows and columns; sum, average, count, median, min, max. |
| K-Means Clustering & PCA Explorer | Cluster numeric data, see elbow, silhouette and a PCA scatter. |
| ROC Curve, PR & Confusion Matrix Lab | Scores and labels in: ROC/PR curves, AUC, and metrics at any threshold. |
| Graph & Network Analyzer | Edit graphs as text or on canvas; metrics, shortest path, MST, topo sort, cycles. |
| Number Theory & BigInt Lab | Primality, factoring, gcd, modular arithmetic, CRT and sequences on big integers. |
| Markov Chain & Monte Carlo | Stationary distribution, classes, hitting times, absorption, n-step and simulation. |
| Queueing Theory & Erlang Lab | M/M/1, M/M/c, finite capacity, M/G/1, Erlang B/C and staffing. |
| Boolean Logic & Truth Table Lab | Truth tables, minimal SOP/POS, Karnaugh map, equivalence and gate diagrams. |
| Cellular Automata & Game of Life | Life-like 2D rules, Brian's Brain and Wolfram 1D rules with RLE import/export. |
| Fourier Epicycle Drawer | Draw a shape and watch spinning circles redraw it with a Fourier series |
| Fractal Explorer: Mandelbrot, Julia & Newton | Explore Mandelbrot, Julia, Burning Ship, Tricorn and Newton fractals on the GPU |
| Strange Attractors & Chaos | Orbit 3D chaotic systems like Lorenz and Rossler and see sensitive dependence |
| Geometry & Vector Lab | Shapes, solids, triangles, vectors, coordinate geometry and the unit circle |
| Periodic Table & Chemistry Lab | 118 elements with properties, plus dilution, gas, molar mass and pH calculators |
| Chemical Equation Balancer & Stoichiometry | Balance equations exactly, then get moles, grams, limiting reagent and yield |
| DNA, RNA & Protein Lab | Analyse sequences: GC%, Tm, 6-frame translation, ORFs, restriction sites, protein mass |
| Flashcards & Spaced Repetition | Make decks and study with SM-2 spaced repetition, quizzes and stats |
| Electronics & Circuits Lab | Resistor colour code, Ohm's law, dividers, RC/RLC with Bode plots |
| Projectile & Kinematics Lab | Trajectories with drag and wind, SUVAT solver, free fall and incline |
| Electric Field & Lorentz Lab | Point-charge field lines, equipotentials, and charged particles in B and E fields |
| Wave Tank, Interference & Optics | Wave superposition, double slit, 2D ripple tank, Snell's law and thin lens |
| N-Body Gravity & Chaos Pendulum | Gravity sandbox with orbit presets, plus double and triple pendulum chaos |
| Beam Shear & Bending Moment | Beam reactions, shear, moment and deflection diagrams with working |
| Orbital Mechanics & Hohmann Transfer | Orbit period, speeds, Hohmann and bi-elliptic transfers, plane change |
| Sun, Moon & Sky Calculator | Sunrise, sunset, twilight, sun path and moon phase for any place and date |
| Epidemic SIR/SEIR & Vaccination Lab | SIR, SEIR and SEIRD curves with vaccination, lockdowns and a spatial grid |
| Population Dynamics & Ecosystem Lab | Growth, predator-prey, competition and a grid ecosystem |
| Citation & BibTeX Manager | Add references from a DOI, ISBN, URL or arXiv ID and format them in APA, MLA, Chicago, IEEE and BibTeX. |

### Lifestyle

| Tool | Description |
| --- | --- |
| HIIT Timer, Hydration & Pace | Interval workout timer, water tracker, and running pace math. |
| Macro TDEE Planner & Grocery List | Compute daily TDEE calories, tune protein/carb/fat % and bundle a shopping checklist. |
| TDEE, Macro Split, BMI & Running Pace Lab | BMR/TDEE, BMI, macro split, hydration, and race finish splits. |
| Strength 1RM, Barbell Plates & Log | Estimate 1-rep max, load barbell plates per side, and log PR lifts. |
| 90m Sleep Cycle & Caffeine Curve | Plan wake and bed times on 90-minute cycles and plot caffeine decay. |
| V60 Coffee Ratio & Bakers Hydration | Scale pour-over bloom and pours by ratio, or compute sourdough hydration %. |
| Habit Streak Tracker | Daily habit check-ins with streak tracking and 12-week activity heatmaps. |
| Off-Grid Solar & Battery Sizer | Size PV wattage, MPPT current, inverter VA & battery bank from loads. |
| Appliance Electricity Cost & EV Charge Calc | Appliance kWh bills, CO2 footprint, and EV battery charge time and cost. |
| 3D Print Spool & Cost Lab | Spool tracker, filament job cost estimator, and volumetric flow meter. |
| DoF, Hyperfocal & ND Optics | Depth of field, hyperfocal distance, and ND stop long-exposure calculator. |
| Vehicle Fuel MPG / Wh/km & Service Log | Log fuel economy (MPG, L/100km, EV Wh/km) and get due service alerts. |
| Home Inventory, Serials & Warranty Tracker | Track home assets, serials, insurance totals & warranty expiries with CSV export. |
| Raised Bed Soil & Companion Planting Guide | Raised-bed soil volume and bags, square-foot crop counts, and companion checks. |
| Daily Journal & Log | Private mood-tagged daily reflection entries with instant Markdown export. |
| Recipe Scaler & Grocery Vault | Save recipes, scale kitchen fractions, and merge grocery lists. |
| Trip & Backpacking Gear Weight Planner | Track gear weight across categories with base vs worn subtotals and a checklist. |
| Smart Packing List & World Plug/Voltage Guide | Packing checklists by trip length and climate, plus plug, voltage and emergency guide. |
| Schengen 90/180 Rolling & Passport Check | Check Schengen 90/180-day rolling windows across trips, plus passport validity. |
| Grade-1 Braille, 6-Dot Cell & NATO Phonetic | Encode and decode Grade-1 Braille with a 6-dot cell and NATO phonetics. |
| Pet Age, Daily Calories (RER/DER) & Safety | Dog and cat human age, daily kcal and kibble cups, plus chocolate toxicity estimate. |
| Tabletop RPG Dice Roller & Odds Sim | Roll NdX+M and keep-highest expressions, with probability histograms. |
| Tournament Knockout & Swiss Standings | Build elimination brackets, round-robin fixtures, and Swiss Buchholz standings. |
| Emergency Preparedness & CR80 Wallet PDF | Size household water and kcal supplies and print CR80 emergency wallet cards. |
| International Shoe, Clothing & Ring Converter | Convert US, UK, EU and cm shoe, top and ring sizes. Rough guide. |

The tool list lives in [`src/config/tools.ts`](./src/config/tools.ts) — that file is the source of truth if this table drifts.

## Tech stack

Next.js 16 (App Router, standalone output) · React 19 · TypeScript · Tailwind CSS 4 · Zustand · IndexedDB (`idb`) for local history/persistence · PWA via `@ducanh2912/next-pwa`.

## Getting started

Requirements: Node 20+, [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
pnpm build   # production build
pnpm start   # run the production build
pnpm lint    # eslint
```

## Docker

A multi-stage `Dockerfile` (standalone Next.js output) is included:

```bash
docker build -t gawe-app .
docker run -p 3000:3000 gawe-app
```

## Deploy to Railway

Click the button above, or manually:

1. Push/fork this repo to your own GitHub account.
2. On [Railway](https://railway.app), create a new project → **Deploy from GitHub repo**.
3. Railway detects the `Dockerfile` automatically — no build config needed.
4. No environment variables are required to run. Optionally set `NEXT_PUBLIC_UMAMI_WEBSITE_ID` (and `NEXT_PUBLIC_UMAMI_URL` if self-hosting) to enable Umami analytics — see [`.env.example`](./.env.example).

## Deploy to Vercel

Click the button above, or manually:

1. Push/fork this repo to your own GitHub account.
2. On [Vercel](https://vercel.com/new), import the repo — it's auto-detected as Next.js, no config needed (the `Dockerfile` is ignored; Vercel uses its own build pipeline).
3. No environment variables are required. Optionally set `NEXT_PUBLIC_UMAMI_WEBSITE_ID` (and `NEXT_PUBLIC_UMAMI_URL` if self-hosting) for Umami analytics — see [`.env.example`](./.env.example).

Note: the PWA service worker (`@ducanh2912/next-pwa`) and `sharp`-based image tools both work fine on Vercel's serverless runtime — no changes needed from the Railway/Docker setup.

## Contributing

Contributions welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) for the dev setup, project conventions, and how to add a new tool.

## License

MIT — see [LICENSE](./LICENSE).

## Third-party notices

The whiteboard tool uses [tldraw](https://tldraw.dev), which ships under its own license (free tier requires a "Made with tldraw" watermark; a paid business license removes it). This is separate from this repo's MIT license and only applies to that dependency.

## AI-assisted development

Parts of this codebase were written with AI coding assistants (Claude). All AI-generated code is human-reviewed before merge; contributions using AI tools are welcome under the same review standard — see [CONTRIBUTING.md](./CONTRIBUTING.md#ai-assisted-contributions).
