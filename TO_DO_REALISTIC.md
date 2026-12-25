# Realistic recreations: notes

Working notes for making the recreated museums look like the real buildings. The owner judges each room by
eye: a photograph of the real room beside the model from the same place, worked on until the two are the same.
Ticked items are done and checked that way. The engine is described in docs/DEVELOPMENT.md ("A real building, to
plan", "A real ceiling, photographed"); the steps are in the recreate-a-space skill, section 6.

## How to work

1. Collect photographs of every room from Wikimedia Commons (one per room at least, its end walls, its ceiling
   straight up and from each side). Keep author and licence; keep the files in a scratch folder, never in the
   repo.
2. Measure: place, length and doors from OpenStreetMap (`node scripts/osm-rooms.mjs`); width and height from
   the photographs, against a painting of known size or a visitor. The survey's outlines include the walls.
3. Give each photograph its camera in the model, in a views file (`scripts/fit-photo.mjs` from marks, or by
   eye).
4. Shoot and pair: `node scripts/shot-space.mjs louvre <dir> vN full http://localhost:3000 --views views.json`,
   then `node scripts/pair-shots.mjs views.json <photoDir> <dir> vN <pairsDir>`.
5. List what differs, in this order: size, form, colour and light, the hang. Change `src/lib/spaces.ts` or the
   engine, shoot again.
6. Check: `node scripts/check-space.mjs louvre`, `node scripts/fps-space.mjs louvre`, `npx tsc --noEmit`,
   `npm run check-layout`, `npm run test:performance`, a phone upright and sideways.

## The Louvre, Denon wing (`louvre-denon`)

### Salon Carré (708)

- [x] Heights from five ceiling photographs fitted together: 10.5 m to the attic, 13.9 m to the cornice, 18 m
      to the glass (the Louvre's own page says the ceiling is at 14 m).
- [x] The real ceiling: six photographs laid on the vault from where each was taken, raised in relief.
- [x] Grey-white walls, the white lighting beam round the room, the free-standing panels, the blue wave sofas.
- [x] The four sides toned to one another from the same part of each photograph; the row of painters' names carried
      on into the corners no photograph reaches.
- [ ] The photographs are by four photographers: the north side still looks a little hazy near the glass.
- [ ] Relief comes from how light the photograph is. The figures stand out but are not sculpted in the round;
      a depth map per photograph (or modelled figures for the four corners) would do better.
- [ ] The real hang is denser and larger (the Maestà is 4.3 m high); some panels have no size on record.

### Grande Galerie (710, 712, 716)

- [x] 9.9 m wide, 7.75 m to the cornice (measured against a visitor), round vault glazed along its crown.
- [x] Eight arches on paired marble columns (grey toward the Salon Carré, red-brown further west) and a plain
      band of vault between each two: nine bays, as the gallery is described. Pilasters and columns with modelled
      gilt capitals, niches with real depth, a three-step cornice with gilt eggs, a carved leaf border round each
      field of glass, cables from cornice to picture, ochre pedestals, red-brown plinth, grey frieze, chequered
      oak floor with a lane of chevrons, round grey sofas, cords before the walls.
- [ ] The arches' exact places are not published: evenly spaced here, two moved about 2.5 m to clear a door.
- [ ] 138 works hang where the real gallery has several hundred: this collection has 164 for it, and the walls hold
      no more at the present spacing (`works: 146` in museum-rooms.ts, so that the lesser known stay out).
- [ ] The niches are empty: the real ones hold statues (no sculpture on the floor, as the owner asked).

### Salle des États (711)

- [x] Midnight blue walls, a ceiling of glass, the Mona Lisa behind glass on her own wall with the oak shelf
      and the curved rail, the Wedding at Cana on the wall facing her.
- [x] Measured again from two photographs of one phone (its lens on record), scaled by the Mona Lisa's own panel:
      18.1 m between the hanging walls (the survey's 20.5 is the building's), 12.9 m to the cornice (was 10.6),
      glass of eleven panes 11.6 m across in a deep white cove, her wall 10.6 by 8.6 m (built 9.6 by 7.9, by eye beside the photographs), the case, the oak shelf and
      the rail at their real sizes, slate-blue walls, warmer oak, two rows of works, no bench.
- [ ] The real side walls hang more works; the wall behind the Mona Lisa's case is in three panels.
- [ ] Veronese's oval ceiling canvas hangs with the white corners of its photograph.

### Salon Denon (701)

- [x] Square under its vault; the vault is a photograph straight up from the middle of the floor (Müller's
      four scenes, the eagles and palms).
- [x] The upper storey set back behind a gallery with its rail, over a bracketed cornice; three windows on the
      Cour Napoléon and one each side; black door cases.
- [ ] Which vault scene is over which wall is an assumption (from where the sun fell in the photograph).
- [ ] How far back the upper windows stand is estimated.
- [ ] The real canvases are far larger and hang up to the cornice.
- [ ] The real floor is in Versailles panels, not the chequer.

### Salle Mollien (700) and Salle Daru (702)

- [x] 12.6 m wide and 10 m to the cornice (measured against the Coronation of Napoleon and the Sabine Women).
- [x] Dark red panels, black plinth, gilt cornice, long skylight of small panes in dark bars, two rows of great
      canvases, black leather daybeds, cords, the key works where they hang.
- [x] The coves are the real painting: one photographed stretch (the crowned eagle between its garlands) repeated.
- [x] Pearls along the gilt cornice, carved eggs on the skylight's curb, a duller red settled against several
      photographs.
- [ ] Some of the real cartouches hold a painter's name instead of the eagle.

### Salle des Sept-Mètres (709)

- [x] From its own photographs: 7.75 m high, chevron floor, cream walls over a plain grey plinth, a deep cove round
      glass of small panes, cables from the cornice, the free-standing walls in their grey stone frames.
- [ ] The free-standing walls are placed by eye.

### The rest of the Louvre

- [ ] Richelieu and Sully are still the old style (`/museums/louvre-richelieu-sully`): make them spaces.
- [ ] Several levels in one space (stairs or a lift between them).
- [ ] The Galerie d'Apollon and the Spanish rooms behind the shut doors.

## The National Gallery, London (`national-gallery-barry`)

Fifteen rooms of the main floor: the Central Hall, the Barry Rooms and their neighbours (32 to 41), the Wohl
Galleries (43 to 45) and Room 46, from the gallery's own map scaled by OpenStreetMap. 216 works: 181 in the rooms the
gallery's site lists them in, 35 more of its collection filling the walls round them.

- [x] The octagon under its dome: the measures from five photographs fitted together, the dome itself a photograph
      from the middle of the floor. The four arms under coffered vaults behind black marble columns with modelled
      capitals, Room 32 with its lantern and painted lunettes, 34 and 33, the Central Hall's screen.
- [ ] One photographed relief stands over the ends of three of the arms (each real one is different).
- [ ] No photograph found of Rooms 39, 41 and 46: their looks are taken from the rooms beside them.
- [ ] The Central Hall is sparse: the collection holds seven of its works.
- [ ] Eight listed works find no wall: three of Corot's Four Times of Day (Room 40), Panini's Roman Ruins (37), two
      Guardis (33), Reni's Adoration (too tall for Room 32 as built) and Seurat's Bec du Hoc, whose size
      in the data is ten times too large (816 by 648 cm for 81.6 by 64.8): correct it at the source.
- [ ] Private loans the gallery shows (a Monet Grainstack, Waterlilies and Still Life, a Cézanne) are not in the
      collection, and no other museum's version stands in for them.
- [ ] Heights other than the octagon's are judged from photographs, not measured.

## The engine

- [x] Rooms measured from the survey and from photographs; doors, windows, free-standing walls, pinned works.
- [x] Vault forms (cove, barrel, cloister), attics set back behind a gallery, glazing, niche bays, arches with
      their own marble, cords and rails, seats of a room's own, two rows of great canvases.
- [x] Photographed ceilings laid from each photograph's own camera, toned to sit together, raised in relief on
      the full tier, flat and smaller on the fast tier.
- [x] Tools: osm-rooms, fit-photo, shot-space with a views file, pair-shots, check-space, fps-space.
- [x] A painted cove from one photographed stretch of it, repeated (`tile`); a row of panels carried on (`shift`).
- [x] A classical order: columns, capitals, entablatures, coffered vaults, a dome, a lantern, cut corners.
- [ ] Photographed walls, not only ceilings.
- [ ] Round rooms (a rotunda is drawn as its bounding room).
- [ ] Next museum: start from the skill, section 6, and this file's "How to work".

## Licences

- The plans derive from OpenStreetMap (ODbL); the ceiling photographs are from Wikimedia Commons (CC BY-SA and
  CC0), loaded from there and credited in NOTICE.md. Add every new photograph to NOTICE.md when it goes in.
