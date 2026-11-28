# Credits

## Photos

Every photo in this repo was generated for LendLoop with OpenAI image generation (via Codex CLI) on 2026-11-27. They show no real people and no real brands; the tools are generic and unbranded. LendLoop, Palmetto Park and every person in the seed data are fictional.

The repo holds resized WebP copies of the originals. Which original each file comes from:

| Repo files | Original (prompt below) |
| :--- | :--- |
| `seed/photos/items/<name>.webp` | `items/<name>.jpg`, 1000 x 1000 |
| `seed/photos/items/camping-tent-2.webp` | `lifestyle/camping-cooler.jpg`, cropped 4:3 |
| `seed/photos/items/extension-ladder-2.webp` | `lifestyle/shutters-ladder.jpg`, cropped 4:3 |
| `seed/photos/items/hedge-trimmer-2.webp` | `lifestyle/hedge-hibiscus.jpg`, cropped 4:3 |
| `seed/photos/items/party-tent-2.webp` | `lifestyle/backyard-party.jpg`, cropped 4:3 |
| `seed/photos/items/pressure-washer-2.webp` | `lifestyle/pressure-wash.jpg`, cropped 4:3 |
| `seed/photos/people/<name>.webp` | `people/<name>.jpg`, 400 x 400 (member avatars) |
| `seed/photos/covers/garage.webp`, `garden`, `party`, `palms`, `driveway` | `lifestyle/garage-shed.jpg`, `hedge-hibiscus.jpg`, `backyard-party.jpg`, `tall-palms-sky.jpg`, `pressure-wash.jpg`, cropped 1600 x 600 |
| `seed/photos/covers/lawn.webp`, `leaves.webp` | `textures/lawn-closeup.jpg`, `textures/sage-leaves.jpg`, cropped 1600 x 600 |
| `src/images/lawn.webp`, `sky.webp` | `textures/lawn-closeup.jpg`, `textures/sky-clouds.jpg` (landing hero, lawn card, final call to action) |
| `src/images/handoff.webp` | `lifestyle/hero-handoff.jpg` (sign-in background) |
| `src/images/shutters.webp`, `fence.webp`, `drill-sky.webp` | `lifestyle/shutters-ladder.jpg`, `fence-handoff.jpg`, `hand-holding-drill-sky.jpg` (landing) |
| `src/images/<item>.webp` | `items/<item>.jpg`, 800 x 800 (landing category tiles and hurricane kit; marketing images, not listings) |
| `src/images/p-<name>.webp` | `people/<name>.jpg`, 240 x 240 (landing testimonials and lender chips) |
| `emails/img/hero-*.jpg`, `life-*.jpg`, `tile-*.jpg` | `lifestyle/hand-holding-drill-sky.jpg`, `tall-palms-sky.jpg`, `textures/sky-clouds.jpg` (mail headers, split into sky band and card top); `lifestyle/<name>.jpg`, 800 x 524 (closing photo); `items/<item>.jpg`, 288 x 288 (category tiles). JPEG for e-mail clients |

### Prompts

Each prompt was prefixed with: Use your built-in image generation tool to create ONE image ...

### lifestyle/hero-handoff.jpg

Landscape 3:2 photo. Two neighbours of different ages and backgrounds in a sunny Florida driveway in front of a pastel house, one hands a cordless drill to the other, mid-gesture, both smiling, palm trees and a hibiscus bush behind, parked car edge visible. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/shutters-ladder.jpg

Landscape 3:2 photo. A person on an aluminium extension ladder fitting a hurricane shutter panel to the window of a pastel Florida house, a neighbour at the bottom holding the ladder steady and looking up, palm tree nearby, bright hazy daylight. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/backyard-party.jpg

Landscape 3:2 photo. Daytime Florida backyard with folding tables and a large white party tent being set up, several people of mixed ages carrying chairs and unfolding a table, green lawn, palms, a pastel house in the background. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/hedge-hibiscus.jpg

Landscape 3:2 photo. A woman in her 40s trimming a flowering hibiscus hedge with a cordless hedge trimmer in a Florida front yard, mid-movement, sunglasses pushed up on her head, clippings on the grass, pastel house behind. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/pressure-wash.jpg

Landscape 3:2 photo. A person pressure washing grey pavers on a Florida driveway with a pressure washer, a clean stripe visible against the dirty pavers, wet shine, palm tree and low house in the background, water mist and spray. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/garage-shed.jpg

Landscape 3:2 photo. A bright tidy open garage with a pegboard wall and shelves holding shared tools, ladders, and a coiled hose, a kid and a parent looking at a folded camping tent bag they are picking from a shelf, daylight streaming in from the open door onto a light floor. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/fence-handoff.jpg

Landscape 3:2 photo. Close-up of two pairs of hands passing a red-free plain grey metal toolbox over a low white picket fence, soft palm-leaf shadows on the fence and the grass, bright hazy daylight, only hands and forearms and a bit of casual clothing visible. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/camping-cooler.jpg

Landscape 3:2 photo. A family of three (two parents and a child) loading a packed tent bag and a small camping stove into the open trunk of a generic unbranded hatchback car in a Florida driveway, mid-movement, palm trees behind, a cooler beside the car. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/tall-palms-sky.jpg

Portrait 2:3 photo. Looking straight up at tall royal palm trees with fronds against a soft blue Florida sky with a few thin clouds, wide angle, large clean areas of sky, space for text, calm and bright. No people. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### lifestyle/hand-holding-drill-sky.jpg

Portrait 2:3 photo. A hand holding an unbranded generic cordless drill up against a soft blue sky with palm fronds at the edges, like a casual product hero but looking like a real phone photo, plain matte drill body in neutral grey and one muted accent colour, no logos or text on it, lots of empty sky above. Style: casual iPhone photo taken by a friend, slight wide angle, everything sharp, no bokeh or blurred background, soft hazy Florida daylight (not harsh noon, no sunset, no HDR, no backlight), low contrast, lifted shadows, natural colours, slightly tilted tight framing, people caught mid-movement, real skin with shine and freckles. Tools are generic and unbranded: no logos, no brand names, no readable text, letters, numbers or watermarks anywhere in the image. It must NOT look like an ad or stock photo.

### items/cordless-drill.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a generic unbranded cordless drill with a battery pack, lying on its side on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/circular-saw.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a generic unbranded corded circular saw, lying on its side with the blade guard visible on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/socket-set.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of an open plastic socket wrench set case with neatly arranged sockets and a ratchet handle, no markings on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/hedge-trimmer.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a generic unbranded cordless hedge trimmer with long blade, lying diagonally on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/wheelbarrow.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a single-wheel garden wheelbarrow standing upright, metal tray and wooden handles on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/leaf-blower.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a generic unbranded handheld cordless leaf blower, lying on its side on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/stand-mixer.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a kitchen stand mixer with its bowl and whisk attachment, plain colour, no logos, standing on the concrete on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/pasta-machine.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a manual hand-crank stainless steel pasta machine with a clamp, with a few strands of fresh pasta on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/camping-tent.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a packed camping tent in a green carry bag with a bundle of tent poles lying next to it on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/camping-stove.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a compact portable two-burner camping stove, lid open, standing on the ground on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/pressure-washer.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of an electric pressure washer with a coiled hose and spray wand lying next to it on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/carpet-cleaner.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of an upright household carpet cleaner machine with water tank, standing on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/extension-ladder.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a two-section aluminium extension ladder lying diagonally across the frame on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/party-tent.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a folded white pop-up party canopy tent packed in its grey carry bag with wheels, lying on the ground on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/hand-truck.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a two-wheeled hand truck dolly standing upright, metal frame with rubber tyres on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/projector.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a small portable home projector, white body, with its power cable coiled beside it on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/kids-bike-trailer.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of a folded children's bicycle trailer with its fabric canopy and wheels, a small kids bike trailer on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### items/paddleboard.jpg

Square 1:1 photo, shot from slightly above with a casual phone, of an inflatable stand-up paddleboard rolled up with a paddle and a pump beside it on a sun-washed light concrete driveway with soft palm-leaf shadows falling across the concrete. The object fills about 60 percent of the frame, everything sharp, no people, soft hazy daylight, low contrast, natural muted colours, unbranded generic product with no logos and no text anywhere. Not a studio shot, not an ad.

### people/alex.jpg

Square 1:1 casual iPhone portrait taken by a friend outdoors in Florida, head and shoulders, friendly natural expression, a man in his 30s with short dark hair and light stubble, white t-shirt, palm trees and a pastel wall softly visible behind. Slight wide angle, everything sharp, no bokeh, soft hazy daylight, low contrast, natural skin with shine, freckles and pores, little make-up, slightly tight and a bit tilted framing. No text, no logos on clothing, no watermark. Not a studio headshot, not an ad.

### people/maya.jpg

Square 1:1 casual iPhone portrait taken by a friend outdoors in Florida, head and shoulders, friendly natural expression, a woman in her 40s with curly dark hair and a warm smile, light linen shirt, standing in a sunny driveway with a hibiscus hedge behind. Slight wide angle, everything sharp, no bokeh, soft hazy daylight, low contrast, natural skin with shine, freckles and pores, little make-up, slightly tight and a bit tilted framing. No text, no logos on clothing, no watermark. Not a studio headshot, not an ad.

### people/jonas.jpg

Square 1:1 casual iPhone portrait taken by a friend outdoors in Florida, head and shoulders, friendly natural expression, a young man in his 20s with a light skin tone and messy blond hair, casual grey t-shirt, backyard lawn and palm behind. Slight wide angle, everything sharp, no bokeh, soft hazy daylight, low contrast, natural skin with shine, freckles and pores, little make-up, slightly tight and a bit tilted framing. No text, no logos on clothing, no watermark. Not a studio headshot, not an ad.

### people/priya.jpg

Square 1:1 casual iPhone portrait taken by a friend outdoors in Florida, head and shoulders, friendly natural expression, a woman in her 30s of South Asian background with long dark hair, simple top, small stud earrings, in front of a white fence and green leaves. Slight wide angle, everything sharp, no bokeh, soft hazy daylight, low contrast, natural skin with shine, freckles and pores, little make-up, slightly tight and a bit tilted framing. No text, no logos on clothing, no watermark. Not a studio headshot, not an ad.

### people/tom.jpg

Square 1:1 casual iPhone portrait taken by a friend outdoors in Florida, head and shoulders, friendly natural expression, a man in his 60s with grey hair and a weathered friendly face, sun hat pushed back, polo shirt, front yard with a palm behind. Slight wide angle, everything sharp, no bokeh, soft hazy daylight, low contrast, natural skin with shine, freckles and pores, little make-up, slightly tight and a bit tilted framing. No text, no logos on clothing, no watermark. Not a studio headshot, not an ad.

### people/lea.jpg

Square 1:1 casual iPhone portrait taken by a friend outdoors in Florida, head and shoulders, friendly natural expression, a woman in her late 20s with a messy bun and freckles, light denim shirt, standing outside near a pastel house wall. Slight wide angle, everything sharp, no bokeh, soft hazy daylight, low contrast, natural skin with shine, freckles and pores, little make-up, slightly tight and a bit tilted framing. No text, no logos on clothing, no watermark. Not a studio headshot, not an ad.

### people/sam.jpg

Square 1:1 casual iPhone portrait taken by a friend outdoors in Florida, head and shoulders, friendly natural expression, a person in their 50s with short silver hair and glasses, relaxed shirt, smiling, garden with greenery behind. Slight wide angle, everything sharp, no bokeh, soft hazy daylight, low contrast, natural skin with shine, freckles and pores, little make-up, slightly tight and a bit tilted framing. No text, no logos on clothing, no watermark. Not a studio headshot, not an ad.

### textures/lawn-closeup.jpg

Landscape 3:2 photo. Close-up of lush green lawn grass with small white wildflowers (daisies and clover blossoms) scattered through it, shot from low above, everything sharp, soft hazy daylight, low contrast. No people, no text.

### textures/sage-leaves.jpg

Landscape 3:2 photo. Palm and monstera leaves in soft diffuse daylight in muted sage and deep green tones, layered overlapping leaves with gentle shadows, calm and flat-lit, suitable as a section background. No people, no text.

### textures/sky-clouds.jpg

Landscape 3:2 photo. Soft pale blue Florida sky with a few small white clouds, nothing else in the frame, wide and calm. No people, no text.

## Fonts

- Allo by Josh Puckett, SIL Open Font License 1.1, `src/fonts/allo/OFL.txt`. The web file is a Latin subset of `AlloVariableFriendly.woff2` (weight and optical size axes kept), made with fontTools.
- LendLoop Display, derived from Bagel Fat One by The Bagel Fat Project Authors (designer Kyung-won Kim, JAMO), SIL Open Font License 1.1: `src/fonts/display/OFL.txt`, changes in `src/fonts/display/FONTLOG.txt` (renamed, new linked-rings ligature for "oo", Latin subset). Used for headings and big numbers, the wordmark and ring mark (`src/components/brand/Wordmark.tsx`, outlined from the font) and the app icon (`src/app/icon.svg`).

## Icons

Lucide (ISC licence), via `lucide-react`.
