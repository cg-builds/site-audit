// Made up small businesses for the fixture eval and the demo's sample sites. Every name, town,
// phone number (555-01xx is reserved for fiction) and .test address here is invented.
//
// Each site starts as a clean site; the flags below plant its flaws. fixtures/labels.json lists,
// by hand, which checks should fire on each one, and eval/fixtures.mjs compares the two.

export const SITES = [
  // ----- clean controls: nothing should fire -----
  { slug: 'maple-ridge-landscaping', name: 'Maple Ridge Landscaping', trade: 'Landscaping and lawn care', town: 'Alder Creek', schema: 'LandscapingBusiness', phone: '(555) 555-0101', colour: '#2f5d3a' },
  { slug: 'copper-kettle-bakery', name: 'Copper Kettle Bakery', trade: 'Bread, pies and wedding cakes', town: 'Willow Bend', schema: 'Bakery', phone: '(555) 555-0102', colour: '#7a3e1d', book: 'Reserve a cake tasting' },
  { slug: 'northfield-plumbing', name: 'Northfield Plumbing', trade: 'Plumbing repairs and water heaters', town: 'Stonebridge', schema: 'Plumber', phone: '(555) 555-0103', colour: '#1f4e79', sitemapInRobots: true },

  // A clean one page site full of near misses: a #section menu, "suspended ceilings", a search box,
  // a gmail address, a title that starts with "Home", a noindex on nothing but in its text.
  { slug: 'quarry-road-masonry', name: 'Quarry Road Masonry', trade: 'Stone walls and home repairs', town: 'Kestrel Falls', schema: 'GeneralContractor', phone: '555.555.0109', email: 'quarryroadmasonry.kestrel@gmail.com', colour: '#5a5048', onePage: true, title: 'Home repairs and stone walls | Quarry Road Masonry', book: 'Schedule a visit' },

  // ----- can customers find you -----
  { slug: 'birchwood-roofing', name: 'Birchwood Roofing', trade: 'Roof repair and replacement', town: 'Alder Creek', schema: 'RoofingContractor', phone: '(555) 555-0104', colour: '#5b3a29', noindex: true, noSitemap: true, noLabels: true },
  { slug: 'riverbend-auto', name: 'Riverbend Auto', trade: 'Brakes, tires and inspections', town: 'Kestrel Falls', schema: 'AutoRepair', phone: '(555) 555-0105', colour: '#333f55', robotsBlock: true, title: 'Home | My Site', noDescription: true, heavy: true },
  { slug: 'foxglove-photography', name: 'Foxglove Photography', trade: 'Weddings and family portraits', town: 'Willow Bend', schema: null, phone: '(555) 555-0106', colour: '#6b3f69', noTitle: true, noH1: true, lateBanner: true },

  // ----- can customers reach you -----
  { slug: 'sunny-paws-grooming', name: 'Sunny Paws Grooming', trade: 'Dog grooming and nail trims', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0107', colour: '#a65e00', plainPhone: true, email: 'you@example.com', book: null, lowContrast: true },
  { slug: 'lakeside-dental', name: 'Lakeside Dental', trade: 'Family dentistry', town: 'Kestrel Falls', schema: 'Dentist', phone: '(555) 555-0108', colour: '#0f6b78', jsForm: true, noViewport: true, noAlt: true },
  { slug: 'harbor-light-cleaning', name: 'Harbor Light Cleaning', trade: 'Home and office cleaning', town: 'Alder Creek', schema: 'CleaningService', phone: null, email: null, noForm: true, colour: '#23536b', brokenLinks: ['/specials-2019', '/team'], tinyLinks: true },

  // ----- broken things and phones -----
  { slug: 'tall-pines-tree-service', name: 'Tall Pines Tree Service', trade: 'Tree removal and stump grinding', town: 'Stonebridge', schema: 'TreeService', phone: '(555) 555-0110', colour: '#3b5323', menuHome: true, wide: true },
  { slug: 'granite-peak-hvac', name: 'Granite Peak HVAC', trade: 'Heating and cooling', town: 'Kestrel Falls', schema: 'HVACBusiness', phone: '(555) 555-0111', colour: '#4a4a4a', tls: 'self-signed', noLang: true },
  { slug: 'meadowview-florist', name: 'Meadowview Florist', trade: 'Flowers and event design', town: 'Willow Bend', schema: 'Florist', phone: '(555) 555-0112', colour: '#8a2f55', tls: 'expiring' },
  { slug: 'cedar-lane-farm', name: 'Cedar Lane Farm', trade: 'Farm stand and pumpkin patch', town: 'Alder Creek', schema: 'LocalBusiness', phone: '(555) 555-0113', colour: '#7c4a03', tls: 'none' },
  { slug: 'silver-spoon-catering', name: 'Silver Spoon Catering', redirectTo: 'old-agency-page', phone: null },
  { slug: 'oak-street-electric', name: 'Oak Street Electric', special: 'parked', phone: null },
  { slug: 'blue-heron-yoga', name: 'Blue Heron Yoga', special: 'suspended', phone: null },
  { slug: 'hilltop-hardware', name: 'Hilltop Hardware', special: 'down', phone: null },

  // ----- the wider checks: content, indexing, trust, media -----
  { slug: 'willow-creek-cabinets', name: 'Willow Creek Cabinets', trade: 'Kitchen cabinets and built in shelves', town: 'Willow Bend', schema: 'LocalBusiness', phone: '(555) 555-0121', colour: '#5c4326', filler: true, sameTitles: true, noInnerDescription: true, copyright: 'Copyright 2019' },
  { slug: 'ironbridge-welding', name: 'Ironbridge Welding', trade: 'Gates, railings and repairs', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0122', colour: '#37474f', canonicalHost: 'old-ironbridge.test', sitemapHost: 'old-ironbridge.test', sessionLinks: true, hiddenServices: true },
  { slug: 'bluebell-daycare', name: 'Bluebell Daycare', trade: 'Daycare and after school care', town: 'Alder Creek', schema: 'ChildCare', phone: '(555) 555-0123', colour: '#31508c', noPrivacy: true, tracker: true, longForm: true, social: true },
  { slug: 'stonecrop-nursery', name: 'Stonecrop Nursery', trade: 'Native plants and garden design', town: 'Kestrel Falls', schema: 'GardenStore', phone: '(555) 555-0124', colour: '#2d6141', jsHome: true, orphan: true, heavyScript: true },
  { slug: 'pinecone-pizza', name: 'Pinecone Pizza', trade: 'Wood fired pizza to go', town: 'Stonebridge', schema: 'Restaurant', badSchema: true, phone: '(555) 555-0125', colour: '#8c2f1b', insecureForm: true, missingPhotos: true, vagueLinks: true },
  { slug: 'lantern-hill-inn', name: 'Lantern Hill Inn', trade: 'Rooms and breakfast', town: 'Willow Bend', schema: 'BedAndBreakfast', phone: '(555) 555-0126', colour: '#5a3d6b', videos: true, mouseOnly: true, slowMs: 2600 },
  { slug: 'cobble-lane-tailor', name: 'Cobble Lane Tailor', trade: 'Alterations and repairs', town: 'Kestrel Falls', schema: 'LocalBusiness', phone: null, email: null, colour: '#444a6d', thin: true, blockAi: true, httpTwin: 'open' },
  { slug: 'fern-hollow-fencing', name: 'Fern Hollow Fencing', trade: 'Wood and wire fences', town: 'Alder Creek', schema: 'LocalBusiness', phone: '(555) 555-0127', colour: '#4b5a2a', canonicalHome: true },

  // Clean, and full of near misses for the checks above: a tracker with a cookie notice, a muted
  // video with controls, a clickable box a keyboard can reach, "Copyright 2012 to this year", one
  // "Learn more", a training crawler kept out, a page 2 with the same title, an http address that forwards.
  { slug: 'amber-mill-theater', name: 'Amber Mill Theater', trade: 'Plays, concerts and films', town: 'Stonebridge', schema: 'EntertainmentBusiness', phone: '(555) 555-0128', colour: '#7a5a00', nearMisses: true, tracker: true, cookieNotice: true, social: true, sameAs: true, canonicalSelf: true, copyright: `Copyright 2012-${new Date().getUTCFullYear()}`, httpTwin: 'redirect' },
  // Clean, but the contact page turns the audit away: nothing may be called missing.
  { slug: 'saddle-brook-fencing', name: 'Saddle Brook Stables', trade: 'Riding lessons and boarding', town: 'Alder Creek', schema: 'LocalBusiness', phone: '(555) 555-0129', email: null, colour: '#6a4a2f', refuse: ['/contact'], book: null },

  // ----- tags, links and sitemaps, from comparing with a commercial crawler -----
  { slug: 'thistle-and-oak-framing', name: 'Thistle and Oak Framing', trade: 'Picture frames made to measure', town: 'Willow Bend', schema: 'LocalBusiness', phone: '(555) 555-0131', colour: '#4d5d3a', title: 'Home - Thistle and Oak', description: 'Picture frames.', noShare: true, twoDescriptions: true },
  { slug: 'marsh-lane-kennels', name: 'Marsh Lane Kennels', trade: 'Boarding and day care for dogs', town: 'Alder Creek', schema: 'LocalBusiness', phone: '(555) 555-0132', colour: '#3f5a66', noInnerH1: true, sitemapDead: ['/summer-camp'], fileAlts: true, oldAddress: true },
  { slug: 'gull-point-charters', name: 'Gull Point Charters', trade: 'Half day fishing trips', town: 'Kestrel Falls', schema: 'LocalBusiness', phone: '(555) 555-0133', colour: '#1f4e6b', sitemapIndex: true, orphan: true, redirects: { '/trips': [301, '/trips-2024'], '/trips-2024': [301, '/our-trips'], '/our-trips': [301, '/services'] }, extraLinks: { '/trips': 'Our trips' } },
  // Clean, and full of near misses: an email hidden by Cloudflare with no script to show it, a
  // forward that only adds a slash, a members page that asks for a login, an http address that
  // takes two steps, a drawing with its own title, one photo named after a road, a short business
  // name, and a sitemap index.
  { slug: 'hazel-run-bindery', name: 'Hazel Run Bindery', trade: 'Book repair', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0134', colour: '#6b2f3a', title: 'Home book repair', hiddenEmail: true, sitemapIndex: true, redirects: { '/about': [301, '/about/'], '/members': [302, '/contact'] }, extraLinks: { '/members': 'Members' }, svgTitle: true },

  // ----- links that do not do what they say, maps, and more template text -----
  { slug: 'pebble-brook-painting', name: 'Pebble Brook Painting', trade: 'House painting inside and out', town: 'Alder Creek', schema: 'HousePainter', phone: '(555) 555-0141', dials: '+15555550151', emailText: 'office@pebble-brook-painting.test', email: 'webmaster@old-pebble.test', colour: '#5a4a7a' },
  { slug: 'cider-press-events', name: 'Cider Press Events', trade: 'Barn weddings and parties', town: 'Willow Bend', schema: 'LocalBusiness', phone: null, extra: '<p>Reach the barn at (555) 555-0142 on weekdays.</p><p><a class="btn" href="tel:5555550152">Call us now</a></p>', mapError: 'script', colour: '#6b4423' },
  { slug: 'juniper-ridge-decks', name: 'Juniper Ridge Decks', trade: 'Decks and porches', town: 'Stonebridge', schema: 'GeneralContractor', phone: '(555) 555-0143', navExtra: '<li><a href="#">Gallery</a></li>', footerExtra: '<p>Questions? Ring us on (555) 555-0153.</p>', colour: '#4a5d23' },
  { slug: 'walnut-grove-upholstery', name: 'Walnut Grove Upholstery', trade: 'Chairs and sofas made new', town: 'Kestrel Falls', schema: 'LocalBusiness', phone: '(555) 555-0144', extra: '<p><a class="btn" href="/">Book your visit</a></p>', mapError: 'frame', colour: '#5d3a1a' },
  { slug: 'mossy-bank-boats', name: 'Mossy Bank Boats', trade: 'Canoe and kayak hire', town: 'Willow Bend', schema: 'LocalBusiness', phone: '(555) 555-0145', extra: '<h2>Your brand</h2><p>Out on the water by ten.</p>', colour: '#1f5f5b' },
  { slug: 'timber-cove-cabins', name: 'Timber Cove Cabins', trade: 'Cabins by the lake', town: 'Alder Creek', schema: 'LodgingBusiness', phone: '(555) 555-0146', extra: '<h2>Our cabins</h2><p>..............</p><p>..............</p>', colour: '#3d4f2f' },
  // Clean, and full of near misses for the six above: numbers with a label each, an extension, a
  // number spelled in letters, "your brand" as plain words, a form label, dotted price lines, an
  // email link with a subject and other capitals, and a sentence about an error that is not a map.
  { slug: 'windmill-row-signs', name: 'Windmill Row Signs', trade: 'Painted signs and van lettering', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0147', dials: '+1-555-555-0147,,12', colour: '#7a2e2e', emailText: 'Hello@Windmill-Row-Signs.test', emailQuery: '?subject=A%20sign', footerExtra: '<p>Cell: (555) 555-0157</p><p>Fax (555) 555-0158</p><p><a href="tel:18005557446">Call 1-800-555-SIGN</a></p>', extra: '<h2>Put your brand on the road</h2><p>We paint your brand on the side of your van.</p><form action="/thanks" method="post"><label>Your business name <input name="business"></label><label>Email <input name="email"></label><button type="submit">Send</button></form><ul><li>Small sign ............ from one day</li><li><span>Large sign</span><span> ............ </span><span>from three days</span></li></ul><p>Oops! Something went wrong with our kiln in May, so tiles are back in June.</p>' },
  // Clean too: two shops with a number each, a menu that opens a list, a link that a script answers,
  // back to top, a business whose own name starts with Gallery, and a map that works.
  { slug: 'gallery-lane-framers', name: 'Gallery Lane Framers', trade: 'Frames, mounts and glass', town: 'Kestrel Falls', schema: 'LocalBusiness', phone: '(555) 555-0148', colour: '#2f4858', mapError: 'none', navExtra: '<li><a href="#">Frames</a><ul><li><a href="/services">Wood frames</a></li></ul></li><li><a id="hours" href="#">Opening hours</a></li><li id="when" hidden>Eight to five</li><script>document.addEventListener("DOMContentLoaded", () => document.getElementById("hours").addEventListener("click", (e) => { e.preventDefault(); document.getElementById("when").hidden = false; }));</script>', footerExtra: '<div><h2>Kestrel Falls shop</h2><p>12 Main Street</p><p>(555) 555-0148</p></div><div><h2>Willow Bend shop</h2><p>40 Mill Road</p><p>(555) 555-0159</p></div><p><a href="#">Back to top</a></p><p><a href="/">Gallery Lane Framers</a></p>' },

  // ----- phone pages, expired domains, script forwards and buttons inside a counted box -----
  { slug: 'lone-elm-saddlery', name: 'Lone Elm Saddlery', trade: 'Saddles made and mended', town: 'Alder Creek', schema: 'LocalBusiness', phone: '(555) 555-0161', colour: '#5b4636', viewport: 'width=1024' },
  { slug: 'old-lantern-antiques', name: 'Old Lantern Antiques', special: 'expired', phone: null },
  { slug: 'swift-creek-tutors', name: 'Swift Creek Tutors', special: 'script-sale', phone: null },
  { slug: 'ridge-top-records', name: 'Ridge Top Records', scriptTo: 'old-agency-page', special: 'script-away', phone: null },
  { slug: 'harvest-lane-diner', name: 'Harvest Lane Diner', trade: 'Breakfast and pie', town: 'Willow Bend', schema: 'Restaurant', phone: '(555) 555-0162', colour: '#7b2d26', mapError: 'dialog', extra: '<div id="counted"><p><a class="btn" href="/">Reserve a table</a></p></div><script>document.getElementById("counted").addEventListener("click", () => { window.clicks = (window.clicks || 0) + 1; });</script>' },
  // Clean: phones get a page of their own, and anything else gets an old wide one.
  { slug: 'mill-pond-cyclery', name: 'Mill Pond Cyclery', trade: 'Bicycle repair and hire', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0163', colour: '#205072', phonePages: true },
  // Clean: only the starting zoom is set, the first page forwards to the real one by script, and a
  // booking link whose own script opens a box on the page.
  { slug: 'stone-arch-pottery', name: 'Stone Arch Pottery', trade: 'Pottery classes and studio time', town: 'Kestrel Falls', schema: 'LocalBusiness', phone: '(555) 555-0164', colour: '#6d4c41', viewport: 'initial-scale=1', scriptHome: '/start', extra: '<p><a id="ask" class="btn" href="/">Book a class</a></p><p id="times" hidden>Classes are on Tuesday and Thursday.</p><script>document.getElementById("ask").addEventListener("click", (e) => { e.preventDefault(); document.getElementById("times").hidden = false; });</script>' },
  // Clean: a computer shop that writes about expired domains and maps that do not load.
  { slug: 'keystone-computer-help', name: 'Keystone Computer Help', trade: 'Computer repair and website help', town: 'Alder Creek', schema: 'LocalBusiness', phone: '(555) 555-0165', colour: '#37506b', extra: '<h2>Has your domain expired?</h2><p>When your domain has expired we can renew it for you. A customer once told us "this page can\'t load Google Maps correctly", and we fixed that too.</p>' },

  // ----- the second round of false alarms and misses from real sites -----
  // Clean: a builder's own phone layout behind a fixed 320 pixel viewport, and a toll free number.
  { slug: 'aspen-row-movers', name: 'Aspen Row Movers', trade: 'Home and office moves', town: 'Willow Bend', schema: 'MovingCompany', phone: '(555) 555-0166', colour: '#3c5a73', viewport: 'width=320, user-scalable=yes', viewportId: 'wixMobileViewport', footerExtra: '<p>Toll free (888) 555-0176</p>' },
  // Still flawed: the same fixed 320 pixel tag on a page drawn for a computer.
  { slug: 'quill-street-print', name: 'Quill Street Print', trade: 'Cards, flyers and banners', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0167', colour: '#4a3b6b', viewport: 'width=320', wide: true },
  // Clean: a booking widget's button with an empty address, a button that scrolls down the same
  // page, a button that opens a form, all answered by one listener on the whole page, and a
  // service "coming soon" on a full site.
  { slug: 'brookside-lawn-care', name: 'Brookside Lawn Care', trade: 'Mowing, mulch and cleanups', town: 'Alder Creek', schema: 'LandscapingBusiness', phone: '(555) 555-0168', colour: '#35602f', book: null, extra: '<h2>Snow plowing coming soon</h2><p>From next winter we plow driveways too.</p><p><a class="livesite-schedule ls-main-action" href="">Schedule Now</a></p><p><a class="btn" data-anchor="anchors-quote" href="/">Request a Quote</a></p><p><a class="btn" href="#">Get a free estimate</a></p><div id="booker" hidden><p>Pick a day for your visit: Monday, Wednesday or Friday.</p></div><div id="estimate" hidden><form action="/thanks" method="post"><label>Your name <input name="name"></label><label>Phone <input name="phone"></label><button type="submit">Send</button></form></div><div style="height:1400px"></div><h2 id="anchors-quote">Ask for a quote</h2><p>Tell us the size of your yard.</p><script>document.addEventListener("click", (e) => { const a = e.target.closest("a"); if (!a) return; if (a.classList.contains("livesite-schedule")) { e.preventDefault(); document.getElementById("booker").hidden = false; } else if (a.dataset.anchor) { e.preventDefault(); document.getElementById(a.dataset.anchor).scrollIntoView(); } else if (a.getAttribute("href") === "#" && /estimate/i.test(a.textContent)) { e.preventDefault(); document.getElementById("estimate").hidden = false; } });</script>' },
  // Clean: a template's placeholder email and call button left in a box that never shows.
  { slug: 'pine-hollow-cleaners', name: 'Pine Hollow Cleaners', trade: 'Dry cleaning and alterations', town: 'Kestrel Falls', schema: 'DryCleaningOrLaundry', phone: '(555) 555-0169', colour: '#2e5266', extra: '<div class="template-box" style="display:none"><p><a href="mailto:info@mysite.com">info@mysite.com</a></p><p><a class="btn" href="tel:5555550179">Call Us</a></p><p>123-456-7890</p></div>' },
  // Flawed: a builder's "launching soon" page, whose menu repeats only the business name.
  { slug: 'velvet-fern-salon', name: 'Velvet Fern Salon', special: 'coming-soon', phone: null },
  // Flawed: a template's placeholder number next to the real one.
  { slug: 'granary-hill-tire', name: 'Granary Hill Tire', trade: 'Tires, brakes and alignments', town: 'Willow Bend', schema: 'AutoRepair', phone: '(555) 555-0170', colour: '#3a3a3a', extra: '<h2>Contact Us</h2><p>Phone: 888-888-5555</p><p>Open six days a week.</p>' },
  // Flawed: the builder's default title.
  { slug: 'sparrow-glen-tutoring', name: 'Sparrow Glen Tutoring', trade: 'Reading and math tutoring', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0171', colour: '#5b4a2e', title: 'Page Navigation' },

  // ----- the third round: tabs, logo links and more parking pages -----
  // Clean: a strip of tabs whose first one is already open, the next ones answered by a listener on
  // the whole page, and the business name as a logo link that stays on the page.
  { slug: 'laurel-ridge-restorations', name: 'Laurel Ridge Restorations', trade: 'Classic car restoration', town: 'Kestrel Falls', schema: 'AutoRepair', phone: '(555) 555-0172', colour: '#3b3b58', navExtra: '<li><a href="#!"><div class="company-logo-wrapper"><span class="nav-logo-txt">Laurel Ridge Restorations</span></div></a></li>', extra: '<h2>Featured restorations</h2><ul class="el-nav uk-tab"><li class="uk-active"><a href="" role="button">1958 roadster</a></li><li><a href="" role="button">1947 pickup</a></li><li><a href="" role="button">1966 coupe</a></li></ul><div id="cars"><p data-car="1958 roadster">A red roadster, new paint and chrome.</p><p data-car="1947 pickup" hidden>A farm pickup, new wood bed and engine.</p><p data-car="1966 coupe" hidden>A blue coupe, new seats and wiring.</p></div><script>document.addEventListener("click", (e) => { const a = e.target.closest(".uk-tab a"); if (!a) return; e.preventDefault(); for (const li of a.closest("ul").children) li.classList.toggle("uk-active", li.contains(a)); for (const c of document.querySelectorAll("#cars p")) c.hidden = c.dataset.car !== a.textContent; });</script>' },
  // Clean: a resale barn that asks for offers and helps shops buy a domain name, on a full page.
  { slug: 'wagon-wheel-resale', name: 'Wagon Wheel Resale', trade: 'Used furniture and tools', town: 'Willow Bend', schema: 'LocalBusiness', phone: '(555) 555-0173', colour: '#6b4b2a', extra: '<h2>Make an offer</h2><p>Every piece in the barn is for sale. Make an offer on anything you see, and buy now or put it on hold for a week.</p><p>We also help other shops buy a domain name and get their first page up.</p>' },
  // Flawed: parking pages in three common wordings.
  { slug: 'hemlock-bend-roofing', name: 'Hemlock Bend Roofing', special: 'parked-ad', phone: null },
  { slug: 'fiddlehead-farm-market', name: 'Fiddlehead Farm Market', special: 'auction', phone: null },
  { slug: 'bramble-court-tile', name: 'Bramble Court Tile', special: 'host-default', phone: null },

  // ----- the fourth round: slideshow dots, scroll menus, other places' numbers, late notices -----
  // Clean: a slideshow with a row of dots under it, and tips that name an inn's and a diner's numbers.
  { slug: 'orchard-gap-windows', name: 'Orchard Gap Windows', trade: 'Window cleaning and screens', town: 'Alder Creek', schema: 'LocalBusiness', phone: '(555) 555-0175', colour: '#2c5d73', extra: '<h2>Our work</h2><div class="card__media"><p>Before and after on Mill Road.</p><div class="card__media__nav"><div class="media__nav-dots">' + '<div>•</div>'.repeat(8) + '</div></div></div><h2>Visiting the area?</h2><p>Stay at the Willow Bend Inn - (555) 555-0177, two minutes from the shop.</p><h3>Where to eat</h3><p>Lunch at the Mill Street Diner, 555.555.0179, is worth the drive.</p>' },
  // Flawed: the builder's default title, behind a menu of scroll links to parts of the same page.
  { slug: 'pine-knoll-excavation', name: 'Pine Knoll Excavation', trade: 'Excavation and driveways', town: 'Stonebridge', schema: 'LocalBusiness', phone: '(555) 555-0178', colour: '#5b4a1f', title: 'HOME | pineknollexcavation', scrollMenu: true },
  // Flawed: a parking notice that a script draws a few seconds after the page loads.
  { slug: 'birch-hollow-paving', name: 'Birch Hollow Paving', special: 'late-parked', phone: null },
  // Flawed: a web agency's notice in place of the site.
  { slug: 'kettle-pond-motors', name: 'Kettle Pond Motors', special: 'back-soon', phone: null },

  // ----- sites that do not let the audit in: no score and no findings -----
  { slug: 'frost-hollow-marina', name: 'Frost Hollow Marina', special: 'forbidden', phone: null },
  { slug: 'juniper-gate-spa', name: 'Juniper Gate Spa', special: 'challenge', phone: null },
  { slug: 'otter-creek-kayaks', name: 'Otter Creek Kayaks', special: 'empty', phone: null },

  // Not a labeled site: where silver-spoon-catering's address wrongly points.
  { slug: 'old-agency-page', name: 'Pixel Orchard Web Design', trade: 'Websites for shops', town: 'Kestrel Falls', schema: 'ProfessionalService', phone: '(555) 555-0120', colour: '#444444', helper: true },
];

const slugWords = (s) => s.replace(/-/g, ' ');

/** All files of one site as a map of path to { status, type, body }. */
export function buildSite(site, { startUrl } = {}) {
  const files = new Map();
  const html = (path, body, status = 200) => files.set(path, { status, type: 'text/html; charset=utf-8', body });

  if (site.special === 'parked') {
    html('/', `<!doctype html><html lang="en"><head><title>${site.slug}.test</title></head><body><h1>${site.slug}.test</h1><p>This domain is for sale. Buy this domain today or make an offer.</p><p>Related searches: electricians, wiring, lighting</p></body></html>`);
    return files;
  }
  if (site.special === 'expired') {
    html('/', `<!doctype html><html lang="en"><head><title>${site.slug}.test</title></head><body><h1>${site.slug}.test</h1><h2>This domain name expired on December 1</h2><p>If you are the owner, sign in to your account to renew it before it is released.</p><p><a href="https://registrar.test/renew">Renew now</a></p></body></html>`);
    return files;
  }
  if (site.special === 'script-sale') {
    html('/', '<!doctype html><html><head><script>window.onload = function () { window.location.replace("/offer"); };</script></head></html>');
    html('/offer', `<!doctype html><html lang="en"><head><title>${site.slug}.test</title></head><body><h1>${site.slug}.test is for sale</h1><p>This domain is for sale. Ask for a price.</p></body></html>`);
    return files;
  }
  if (site.special === 'script-away') {
    html('/', `<!doctype html><html><head><meta http-equiv="refresh" content="0; url=AWAY"></head><body></body></html>`);
    return files;
  }
  if (site.special === 'suspended') {
    html('/', '<!doctype html><html><head><title>Account Suspended</title></head><body><h1>This Account has been suspended.</h1><p>Contact your hosting provider for more information.</p></body></html>');
    return files;
  }
  if (site.special === 'forbidden') {
    for (const p of ['/', '/robots.txt', '/sitemap.xml']) html(p, '<html><head></head><body>403 - Forbidden | Access to this page is forbidden.</body></html>', 403);
    return files;
  }
  if (site.special === 'challenge') {
    html('/', '<!doctype html><html lang="en"><head><title>Just a moment...</title></head><body><h1>Checking your browser</h1><p>Verify you are human by completing the action below.</p></body></html>');
    return files;
  }
  if (site.special === 'empty') {
    html('/', '<!doctype html><html><head></head><body><div id="root"></div></body></html>');
    return files;
  }
  if (site.special === 'coming-soon') {
    // What a builder shows before the site is made: the name, a promise and a sign up box.
    const n = site.name;
    html('/', `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${n}</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:17px/1.5 sans-serif} header,main,footer{padding:16px} nav ul{list-style:none;display:flex;gap:12px;padding:0}</style></head><body><header><nav aria-label="Main"><ul><li><a href="/" title="${n}"><span>${n}</span><span hidden>${n}</span></a></li><li><a href="/" title="${n}">${n}</a></li><li><a href="/" aria-haspopup="menu">More</a></li></ul></nav></header><main><h1>Launching Soon</h1><p>Sign up to hear when we open.</p><form action="/subscribe" method="post"><label>Email <input name="email" type="email"></label><button type="submit">Sign up</button></form></main><footer><p>Copyright 2026 ${n} - All Rights Reserved.</p><p>Powered by a site builder</p></footer></body></html>`);
    return files;
  }
  if (site.special === 'parked-ad') {
    // A parked name dressed up as a service page that sells leads.
    html('/', `<!doctype html><html lang="en"><head><title>Roof Repair | 24/7 Emergency Service | Call (555) 555-0174</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><p>Parked domain, buy it here. Links to independent local providers, no affiliation with prior owner or business.</p><h1>Roof repair</h1><p>Fast, reliable, affordable. Trusted local service.</p><ul><li>Leak repair, flashing and gutters</li><li>Storm damage and emergency tarps</li><li>Shingle, slate and flat roofs</li></ul><p>Licensed and insured. No fix, no fee. Free estimates seven days a week.</p><p><a href="tel:5555550174">Call now (555) 555-0174</a></p><p>By calling, you agree to our terms.</p></body></html>`);
    return files;
  }
  if (site.special === 'auction') {
    html('/', `<!doctype html><html lang="en"><head><title></title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>${site.slug}.test</h1><p>is available on Domain Auctions.</p><p><a href="https://registrar.test/auction">Get This Domain</a></p><h2>Related Search Topics</h2><ul><li>Farm stand</li><li>Fresh produce</li><li>Pick your own</li></ul><p>Copyright 2026 Registrar. Disclaimer: references to any company are not controlled by the registrar.</p></body></html>`);
    return files;
  }
  if (site.special === 'host-default') {
    html('/', `<!doctype html><html lang="en"><head><title>${site.slug}.test</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>Welcome</h1><p>The owner of this domain has not yet uploaded their website.</p><p>Hosting by Example Host.</p></body></html>`);
    return files;
  }
  if (site.special === 'late-parked') {
    html('/', `<!doctype html><html lang="en"><head><title></title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>${site.slug.toUpperCase()}.TEST</h1><div id="notice"></div><script>setTimeout(function () { document.getElementById('notice').innerHTML = '<p>This domain has expired. If you owned this domain, contact your domain registration service provider for assistance.</p>'; }, 2500);</script></body></html>`);
    return files;
  }
  if (site.special === 'back-soon') {
    html('/', `<!doctype html><html lang="en"><head><title>${site.name}</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div class="box"><h3>We'll Be Back Soon!</h3><p>We are working hard to improve your experience. Contact sales@agency.test</p></div></body></html>`);
    return files;
  }
  if (site.special === 'down') return files;

  const domain = `${site.slug}.test`;
  const email = site.email === undefined ? `hello@${domain}` : site.email;
  const book = site.book === undefined ? 'Book a visit' : site.book;
  const nav = [
    ['/', 'Home'],
    ['/services', 'Services'],
    ['/about', 'About us'],
    ['/contact', 'Contact'],
  ];
  const navHtml = nav
    .map(([href, label]) => site.scrollMenu && href !== '/' ? `<li><a data-anchor="part-${href.slice(1)}" href="/">${label}</a></li>` : `<li><a href="${site.onePage ? `#${href.slice(1) || 'top'}` : site.menuHome && href !== '/' ? '/' : href}">${label}</a></li>`)
    .join('') + (site.navExtra ?? '');
  const telDigits = site.phone ? site.phone.replace(/\D/g, '') : null;
  const phoneHtml = !site.phone ? '' : site.plainPhone ? `<span class="phone">Call ${site.phone}</span>` : `<a class="phone" href="tel:${site.dials ?? `+1${telDigits}`}">Call ${site.phone}</a>`;
  const css = `
    *{box-sizing:border-box} body{margin:0;font:17px/1.55 Georgia,serif;color:#222;background:#fbf9f5}
    header{background:${site.colour ?? '#333'};color:#fff;padding:14px 18px} header a{color:#fff}
    .brand{font-size:22px;font-weight:700;text-decoration:none} nav ul{list-style:none;display:flex;flex-wrap:wrap;gap:6px 18px;padding:0;margin:10px 0 0}
    nav a{display:inline-block;padding:8px 0} main{padding:20px 18px;max-width:760px;margin:0 auto} h1{font-size:28px;line-height:1.2}
    h2{font-size:21px} .phone{display:inline-block;margin-top:8px;font-weight:700} img{max-width:100%;height:auto;display:block}
    form{display:grid;gap:12px;max-width:420px} label{display:grid;gap:4px} input,textarea{font:inherit;padding:10px;border:1px solid #777;width:100%}
    button,.btn{font:inherit;display:inline-block;padding:12px 18px;background:${site.colour ?? '#333'};color:#fff;border:0;text-decoration:none}
    footer{padding:18px;background:#ece7dc;font-size:15px} footer a{color:#1a3c5a}
    ${site.wide ? '.prices{width:860px;border-collapse:collapse} .prices td{border:1px solid #999;padding:8px}' : ''}
    ${site.tinyLinks ? '.tiny a{display:block;font-size:13px;line-height:14px;height:14px;width:60px}' : ''}
    ${site.lowContrast ? '.note{color:#c9c4b8}' : ''}`;
  const schema =
    site.schema === null
      ? ''
      : `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': site.schema ?? 'LocalBusiness', name: site.name, telephone: site.phone ?? undefined, address: { '@type': 'PostalAddress', streetAddress: '12 Main Street', addressLocality: site.town, addressRegion: 'NY' }, openingHours: 'Mo-Fr 08:00-17:00', sameAs: site.sameAs ? [`https://www.facebook.com/${site.slug}-made-up`] : undefined })}${''}</script>${site.badSchema ? '<script type="application/ld+json">{"@context": "https://schema.org", "@type": "Menu", "name": "Pizza",}</script>' : ''}`;
  const photo = (label) =>
    `<img ${site.noAlt ? '' : `alt="${label}" `}width="640" height="360" src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${site.colour ?? '#555'}"/><circle cx="500" cy="90" r="46" fill="#f3e3b3"/><path d="M0 360 L180 170 L330 300 L460 190 L640 360 Z" fill="#00000055"/></svg>`)}">`;

  const origin = startUrl ? new URL(startUrl).origin : `https://${domain}`;
  const canonical = (path) => {
    const to = site.canonicalHost ? `https://${site.canonicalHost}${path}` : site.canonicalHome ? `${origin}/` : site.canonicalSelf ? origin + path : null;
    return to ? `<link rel="canonical" href="${to}">` : '';
  };
  // The tag's own words without its address, so the fixture never loads anything from outside.
  const tracker = site.tracker ? "<script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', 'G-MADEUP0000');</script>" : '';
  const share = (title, description) => (site.noShare ? '' : `<meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="${origin}/img/share.jpg">`);
  // How Cloudflare hides an address: the first byte is the key, every letter is mixed with it.
  const hide = (s) => '5a' + [...s].map((c) => (c.charCodeAt(0) ^ 0x5a).toString(16).padStart(2, '0')).join('');
  const page = (path, { title, h1, description, body, home = false }) => {
    const t = home && site.noTitle ? '' : `<title>${home && site.title ? site.title : !home && site.sameTitles ? site.name : title}</title>`;
    const d = (home && site.noDescription) || (!home && site.noInnerDescription) ? '' : `<meta name="description" content="${home && site.description ? site.description : description}">${path === '/services' && site.twoDescriptions ? `<meta name="description" content="${description}">` : ''}`;
    html(
      path,
      `<!doctype html>
<html${site.noLang ? '' : ' lang="en"'}>
<head>
<meta charset="utf-8">
${t}
${d}
${site.noViewport ? '' : `<meta name="viewport" content="${site.viewport ?? 'width=device-width, initial-scale=1'}"${site.viewportId ? ` id="${site.viewportId}"` : ''}>`}
${canonical(path)}
${share(title, description)}
${path === '/services' && site.hiddenServices ? '<meta name="robots" content="noindex">' : ''}
${site.noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}
${home ? schema : ''}
<style>${css}</style>
</head>
<body>
<header><a class="brand" href="/">${site.name}</a>
<nav aria-label="Main"><ul>${navHtml}</ul></nav>
${phoneHtml}</header>
<main>
${(home && site.noH1) || (site.noInnerH1 && ['/services', '/about'].includes(path)) ? `<p><strong>${h1}</strong></p>` : `<h1>${h1}</h1>`}
${body}
</main>
<footer><p>${site.name}, 12 Main Street, ${site.town}, New York. Open Monday to Friday, 8 to 5.</p>
${site.noPrivacy ? '' : '<p><a href="/privacy">Privacy policy</a></p>'}
${site.copyright ? `<p>${site.copyright} ${site.name}</p>` : ''}
${site.social ? `<p><a href="https://www.facebook.com/${site.slug}-made-up">Find us on Facebook</a></p>` : ''}
${tracker}
${site.cookieNotice ? '<p id="notice">We use cookies to count visits. <button type="button">Accept</button> <button type="button">Refuse</button></p>' : ''}
${!email ? '' : site.hiddenEmail ? `<p><a href="/cdn-cgi/l/email-protection#${hide(email)}"><span class="__cf_email__" data-cfemail="${hide(email)}">[email&#160;protected]</span></a></p>` : `<p><a href="mailto:${email}${site.emailQuery ?? ''}">${site.emailText ?? 'Email us'}</a></p>`}
${site.footerExtra ?? ''}
${site.oldAddress ? `<p><a href="${origin.replace('https:', 'http:')}/">${site.name}, since 2011</a></p>` : ''}
</footer>
${home && site.lateBanner ? `<script>setTimeout(() => { const b = document.createElement('div'); b.style.cssText = 'height:420px;background:#eee'; b.textContent = 'Spring sessions are open'; document.body.prepend(b); }, 600);</script>` : ''}
</body>
</html>`,
    );
  };

  const form = '<form action="/thanks" method="post"><label>Your name <input name="name" autocomplete="name"></label><label>Email or phone <input name="reply" type="text"></label><label>What do you need? <textarea name="message" rows="4"></textarea></label><button type="submit">Send</button></form>';
  const longForm = `<form action="/thanks" method="post"><label>Your name <input name="name"></label><label>Phone <input name="phone"></label>${['Street', 'Town', 'Child', 'Birthday', 'Doctor', 'Allergies', 'Start date', 'Days', 'Second contact'].map((l) => `<label>${l} <input name="${l.toLowerCase().replace(' ', '-')}"></label>`).join('')}<button type="submit">Send</button></form>`;
  const bookHtml = book ? `<p><a class="btn" href="https://calendly.com/${site.slug}-made-up">${book}</a></p>` : '';
  const photoFile = (n) => `/img/${n}.svg`;
  const extras = [
    site.fileAlts && ['Asset 2', 'kennel photo 7', 'Yard mockup 4'].map((a) => `<img alt="${a}" width="300" height="160" src="${photoFile(a.replace(/ /g, '-'))}">`).join(''),
    site.svgTitle && `<svg width="60" height="60" role="img" aria-label="An open book"><title>An open book</title><rect width="60" height="60" fill="#6b2f3a"/></svg><img alt="Route 66" width="300" height="160" src="${photoFile('route-66')}">`,
    site.extraLinks && `<p>${Object.entries(site.extraLinks).map(([href, x]) => `<a href="${href}">${x}</a>`).join(' and ')}</p>`,
    site.filler && '<h2>Our story</h2><p>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>',
    site.sessionLinks && '<p><a href="/about?PHPSESSID=8f3a01c2">See our shop</a></p>',
    site.missingPhotos && '<img alt="Our oven" width="320" height="180" src="/img/oven.jpg">',
    site.extra,
    // What Google Maps draws when its key is refused: inside the page, or inside its own frame.
    site.mapError === 'script' && '<h2>Find us</h2><div id="map" style="height:240px"></div><script>setTimeout(() => { document.getElementById("map").innerHTML = \'<div class="gm-err-container"><div class="gm-err-content"><div class="gm-err-title">Oops! Something went wrong.</div><div class="gm-err-message">This page didn\\\'t load Google Maps correctly. See the JavaScript console for technical details.</div></div></div>\'; }, 200);</script>',
    site.mapError === 'dialog' && '<h2>Find us</h2><div id="find" style="height:240px"></div><script>new IntersectionObserver((seen, eye) => { if (!seen.some((s) => s.isIntersecting)) return; eye.disconnect(); setTimeout(() => { document.getElementById("find").innerHTML = \'<div style="background:#fff"><table><tr><td colspan="2"><span>This page can\\\'t load Google Maps correctly.</span></td></tr><tr><td><a href="https://maps.test/help">Do you own this website?</a></td><td><button class="dismissButton">OK</button></td></tr></table></div>\'; }, 200); }).observe(document.getElementById("find"));</script>',
    ['frame', 'none'].includes(site.mapError) && '<h2>Find us</h2><iframe title="Map" loading="lazy" width="320" height="240" src="/maps/embed"></iframe>',
    site.vagueLinks && '<p>Pizza of the week: <a href="/services">click here</a></p><p>Who we are: <a href="/about">Click here</a></p><p>Find us: <a href="/contact">Read more</a></p>',
    site.videos && '<h2>A look around</h2><video autoplay loop muted width="320" height="180" aria-label="The garden"></video><video controls width="320" height="180" aria-label="A word from the owners"></video>',
    site.mouseOnly && '<div class="btn" onclick="this.textContent = \'Twelve rooms, all with a view\'">Show our rooms</div>',
    site.nearMisses && '<video autoplay muted controls width="320" height="180" aria-label="The stage"><track kind="captions" src="data:text/vtt,WEBVTT" srclang="en" label="English"></video><div class="btn" role="button" tabindex="0" onclick="this.textContent = \'Doors open at seven\'">When do doors open?</div><p>Our spring play is about a painter who fills a wall with copy. <a href="/about">Learn more</a> or <a href="/services?page=2">see page two</a>.</p>',
  ].filter(Boolean).join('\n');
  page('/', {
    home: true,
    title: `${site.name} | ${site.trade} in ${site.town}, NY`,
    h1: `${site.trade} in ${site.town}`,
    description: `${site.name} serves ${site.town}, New York. ${site.trade}. Call or write for a free quote.`,
    body: `${site.heavy ? '<img alt="Our shop floor" width="640" height="457" src="/img/shop-floor.bmp">' : photo(`Work by ${site.name}`)}
<p>${site.name} has looked after ${site.town} for twelve years. We answer the phone ourselves and show up when we said we would.</p>
<h2>What we do</h2><ul><li>${site.trade}</li><li>Free written quotes</li><li>Small jobs welcome</li></ul>
${site.wide ? '<h2>Prices</h2><table class="prices"><tr><td>Small tree, up to 20 feet</td><td>from one hour of work</td><td>stump left in place</td><td>wood stacked on site</td></tr><tr><td>Large tree, over 20 feet</td><td>from half a day of work</td><td>stump ground down</td><td>wood hauled away</td></tr></table>' : ''}
${site.lowContrast ? '<p class="note">Please bring proof of vaccination for your dog on the first visit.</p>' : ''}
${site.brokenLinks?.length ? `<p>${site.brokenLinks.map((l) => `<a href="${l}">${slugWords(l.slice(1))}</a>`).join(' and ')}</p>` : ''}
${site.noLabels ? '<h2>Ask for a quote</h2><form action="/thanks" method="post"><input name="name"><input name="email" type="email"><button type="submit">Send</button></form>' : ''}
${site.tinyLinks ? `<p class="tiny">${nav.map(([href, x]) => `<a href="${href}">${x}</a>`).join('')}</p>` : ''}
${site.menuHome ? form : ''}
${extras}
${site.scrollMenu ? `${nav.slice(1).map(([href, label]) => `<h2 id="part-${href.slice(1)}" style="margin-top:900px">${label}</h2><p>${label} at ${site.name}.</p>`).join('')}${form}<script>document.addEventListener('click', function (e) { var a = e.target.closest('a[data-anchor]'); if (!a) return; e.preventDefault(); document.getElementById(a.dataset.anchor).scrollIntoView(); });</script>` : ''}
${bookHtml}
${site.onePage ? `<h2 id="services">Services</h2><p>We also hang suspended ceilings, and we build pages of stone that no index could list. Was your last builder's website suspended in mid air? Ask us about a domain of your own: a walled garden.</p>
<form role="search" action="/search"><label>Search our past jobs <input name="q"></label><button>Search</button></form>
<h2 id="about">About us</h2><p>Two brothers and a truck.</p><h2 id="contact">Contact</h2>${form}` : ''}`,
  });
  if (!site.noPrivacy) page('/privacy', { title: `Privacy | ${site.name}`, h1: 'Privacy policy', description: `What ${site.name} does with your details.`, body: '<p>We keep your name and number only to answer you, and we never pass them on.</p>' });
  if (site.scrollMenu) {
    files.set('/sitemap.xml', { status: 200, type: 'application/xml', body: `<?xml version="1.0"?><urlset><url><loc>${startUrl ? new URL(startUrl).origin : `https://${domain}`}/</loc></url></urlset>` });
    return files;
  }
  if (site.onePage) {
    files.set('/robots.txt', { status: 200, type: 'text/plain', body: 'User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow:\n' });
    files.set('/sitemap.xml', { status: 200, type: 'application/xml', body: '<?xml version="1.0"?><urlset><url><loc>/</loc></url></urlset>' });
    return files;
  }
  page('/services', {
    title: `Services | ${site.name}`,
    h1: 'Our services',
    description: `What ${site.name} does in ${site.town} and nearby.`,
    body: `<p>${site.trade}. We work in ${site.town} and within 25 miles.</p><h2>How it works</h2><ol><li>You tell us what you need.</li><li>We visit and write a quote.</li><li>We agree a day and do the work.</li></ol>`,
  });
  page('/about', {
    title: `About | ${site.name}`,
    h1: `About ${site.name}`,
    description: `Who runs ${site.name} and how we work.`,
    body: `${photo(`The ${site.name} team`)}<p>We are a small local team based in ${site.town}. Our work is insured and our quotes are written down.</p>`,
  });
  page('/contact', {
    title: `Contact | ${site.name}`,
    h1: 'Contact us',
    description: `How to reach ${site.name} in ${site.town}.`,
    body: `<p>Tell us about the job and we will get back to you within one working day.</p>${
      site.noForm ? '' : site.longForm ? longForm : site.insecureForm ? form.replace('/thanks', `http://${domain}/thanks`) : site.jsForm ? '<div class="contact-form" id="contact-form"></div><script src="/js/form-widget.js"></script>' : form
    }${bookHtml}`,
  });
  if (site.jsForm) files.set('/js/form-widget.js', { status: 200, type: 'text/javascript', body: `document.getElementById('contact-form').innerHTML = ${JSON.stringify(form)};` });
  if (site.mapError === 'frame') html('/maps/embed', '<!doctype html><html lang="en"><head><title>Map</title></head><body>The Google Maps Platform rejected your request. The provided API key is invalid.</body></html>');
  if (site.mapError === 'none') html('/maps/embed', '<!doctype html><html lang="en"><head><title>Map</title></head><body><svg width="300" height="200" role="img" aria-label="Map"><path d="M0 90 L300 120" stroke="#777"/></svg><p>Map data. Report a map error</p></body></html>');
  if (site.orphan) page('/spring-sale', { title: `Spring sale | ${site.name}`, h1: 'Spring sale', description: `Spring plants from ${site.name}.`, body: '<p>Ask us about this year\'s plants.</p>' });
  for (const n of [...(site.fileAlts ? ['Asset-2', 'kennel-photo-7', 'Yard-mockup-4'] : []), ...(site.svgTitle ? ['route-66'] : [])]) files.set(`/img/${n}.svg`, { status: 200, type: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="160"><rect width="300" height="160" fill="#7d8f80"/></svg>' });
  for (const [from, [status, to]] of Object.entries(site.redirects ?? {})) {
    if (files.has(from) && to === `${from}/`) files.set(to, files.get(from)); // only a slash is added
    files.set(from, { status, location: to, type: 'text/html; charset=utf-8', body: '' });
  }
  if (site.heavyScript) files.set('/js/bundle.js', { status: 200, type: 'text/javascript', body: `/* ${'an unused widget '.repeat(75_000)} */` });
  if (site.thin) {
    const f = files.get('/');
    f.body = f.body.replace(/(<\/h1>)[\s\S]*?(<\/main>)/, '$1<p>Open again.</p>$2');
  }
  if (site.jsHome) {
    // The page a script driven builder sends: an empty body, filled in later.
    const f = files.get('/');
    const inner = f.body.match(/<body>([\s\S]*)<\/body>/)[1];
    files.set('/js/app.js', { status: 200, type: 'text/javascript', body: `document.getElementById('app').innerHTML = ${JSON.stringify(inner)};` });
    f.body = f.body.replace(inner, () => '<div id="app"></div><script src="/js/app.js"></script>' + (site.heavyScript ? '<script async src="/js/bundle.js"></script>' : ''));
  }
  if (site.scriptHome) {
    // An old habit of some builders: the bare address holds only a script that opens the real page.
    files.set(site.scriptHome, files.get('/'));
    html('/', `<!doctype html><html><head><script>window.location.href = "${site.scriptHome}";</script></head><body></body></html>`);
  }
  if (site.phonePages) {
    for (const f of [...files.values()]) if (/html/.test(f.type)) f.wide = f.body.replace('width=device-width, initial-scale=1', 'width=1100').replace('<main>', '<main><table><tr><td style="min-width:1000px">Best seen on a computer</td></tr></table>');
  }
  for (const p of site.refuse ?? []) html(p, '<html><head><title>403 Forbidden</title></head><body>Forbidden</body></html>', 403);
  if (site.heavy) files.set('/img/shop-floor.bmp', { status: 200, type: 'image/bmp', body: bmp(1400, 1000) });
  if (!site.noSitemap) {
    const base = startUrl ? new URL(startUrl).origin : `https://${domain}`;
    files.set('/sitemap.xml', { status: 200, type: 'application/xml', body: `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...nav.map(([p]) => p), ...(site.orphan ? ['/spring-sale'] : []), ...(site.sitemapDead ?? [])].map((p) => `<url><loc>${site.sitemapHost ? `https://${site.sitemapHost}` : base}${p}</loc></url>`).join('')}</urlset>` });
  }
  if (site.sitemapIndex) {
    files.set('/page-sitemap.xml', files.get('/sitemap.xml'));
    files.set('/sitemap.xml', { status: 200, type: 'application/xml', body: `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${origin}/page-sitemap.xml</loc></sitemap></sitemapindex>` });
  }
  files.set('/robots.txt', {
    status: 200,
    type: 'text/plain',
    body: site.robotsBlock ? 'User-agent: *\nDisallow: /\n' : `${site.blockAi ? 'User-agent: OAI-SearchBot\nUser-agent: PerplexityBot\nDisallow: /\n\n' : site.nearMisses ? 'User-agent: GPTBot\nDisallow: /\n\n' : ''}User-agent: *\nDisallow: /admin/\n${site.sitemapInRobots ? `Sitemap: ${startUrl ? new URL(startUrl).origin : `https://${domain}`}/sitemap.xml\n` : ''}`,
  });
  return files;
}

// An uncompressed photo sized bitmap (about 4 MB), the kind of file a phone upload leaves behind.
function bmp(w, h) {
  const row = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + row * h;
  const b = Buffer.alloc(size);
  b.write('BM', 0);
  b.writeUInt32LE(size, 2);
  b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14);
  b.writeInt32LE(w, 18);
  b.writeInt32LE(h, 22);
  b.writeUInt16LE(1, 26);
  b.writeUInt16LE(24, 28);
  b.writeUInt32LE(row * h, 34);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = 54 + y * row + x * 3;
      b[o] = 60 + ((x * 7 + y * 3) % 90);
      b[o + 1] = 70 + ((x + y * 5) % 80);
      b[o + 2] = 90 + ((x * 3 + y) % 100);
    }
  return b;
}
