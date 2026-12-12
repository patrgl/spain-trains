(function () {
  "use strict";
  const api = window.SubwayBuilderAPI;
  const TAG = "[Spain Trains]";

  if (!api || !api.trains) {
    console.error(TAG, "SubwayBuilderAPI.trains not found");
    return;
  }

  const kmh = (v) => v / 3.6; // km/h -> m/s

  // The game needs a few metres of slack beyond cars x carLength before a platform
  // may hold that many cars (RULES.STATION_LENGTH_BUFFER). The track platform
  // lengths below already include it; this constant is only used by checkFit().
  const STATION_MARGIN = 4;

  // Used only if a built-in base type is missing.
  const FALLBACK = {
    description: "",
    stats: {
      maxSpeed: 25,
      maxSpeedLocalStation: 12,
      maxAcceleration: 1.2,
      maxDeceleration: 1.3,
      maxLateralAcceleration: 0.9,
      maxSlopePercentage: 6,
      crossoverSpeed: 6.7,
      stopTimeSeconds: 20,
      turnaroundTimeSeconds: 90,
      minTurnRadius: 25,
      minStationTurnRadius: 100,
      parallelTrackSpacing: 3.0,
      trackClearance: 0.75,
      minCars: 1,
      maxCars: 4,
      carsPerCarSet: 1,
      capacityPerCar: 80,
      carLength: 20,
      trainWidth: 2.65,
      minStationLength: 20,
      maxStationLength: 80,
      carCost: 1_500_000,
      baseTrackCost: 20_000,
      baseStationCost: 15_000_000,
      trainOperationalCostPerHour: 200,
      carOperationalCostPerHour: 30,
      trackMaintenanceCostPerMeter: 150,
      stationMaintenanceCostPerYear: 40_000,
      tphLimit: 50,
    },
    appearance: { color: "#10b981" },
    portalCost: 4_000_000,
    rampCost: 2_000_000,
    maxOverpassSpan: 80,
  };

  function cloneBase(...ids) {
    for (const id of ids) {
      const t = api.trains.getTrainType(id);
      if (t) return JSON.parse(JSON.stringify(t));
    }
    return JSON.parse(JSON.stringify(FALLBACK));
  }

  // ---------------------------------------------------------------------------
  // IDs
  // ---------------------------------------------------------------------------
  const ID = {
    // Tracks
    ibElec: "es-iberian-3kv-track",
    ibNon: "es-iberian-non-electrified-track",
    madWide: "es-madrid-metro-wide-track",
    madNarrow: "es-madrid-metro-narrow-track",
    metre750: "es-metre-750v-track",
    metre1500: "es-metre-1500v-track",
    bilbao: "es-metre-1500v-bilbao-track",
    metreNon: "es-metre-non-electrified-track",
    // Trains
    m2000: "es-madrid-metro-2000",
    m3000: "es-madrid-metro-3000",
    m7000: "es-madrid-metro-7000",
    m8000: "es-madrid-metro-8000",
    eusko900: "es-euskotren-900",
    renfe436: "es-renfe-436",
    urbos3: "es-caf-urbos-3",
    citadis302: "es-citadis-302",
    civia465: "es-civia-465",
    civia464: "es-civia-464",
    civia463: "es-civia-463",
    civia462: "es-civia-462",
    renfe447: "es-renfe-447",
    renfe453: "es-renfe-453",
    renfe446: "es-renfe-446",
    renfe592: "es-renfe-592",
    fgv4100: "es-fgv-4100",
    fgv5000: "es-fgv-5000",
    fgv4200: "es-fgv-4200",
    fgv4300: "es-fgv-4300",
    bilbaoUT600: "es-bilbao-metro-ut600",
  };

  const DNU = "DO NOT USE AS TRAIN, ONLY AS A TRACK. ";

  // ---------------------------------------------------------------------------
  // Shared stat blocks (train side). Each train spreads one of these FIRST and then
  // lists its own stats, so any stat written on a specific train overrides the
  // shared block. Platform lengths are NOT set on trains: they live on the tracks
  // and trains inherit them (see TRACK_FIELDS).
  // ---------------------------------------------------------------------------
  const METRO_NARROW = {
    trainWidth: 2.3,
    minTurnRadius: 60,
    minStationTurnRadius: 100,
    maxSlopePercentage: 4,
    maxLateralAcceleration: 1.0,
    crossoverSpeed: 8.3,
    stopTimeSeconds: 22,
    turnaroundTimeSeconds: 90,
    parallelTrackSpacing: 2.0,
    trackClearance: 0.6,
    doorsPerCarPerSide: 3,
    minCars: 4,
    maxCars: 6,
    carsPerCarSet: 2,
    defaultCars: 6,
    carLength: 15.0,
  };
  const METRO_WIDE = {
    trainWidth: 2.8,
    minTurnRadius: 125,
    minStationTurnRadius: 150,
    maxSlopePercentage: 4,
    maxLateralAcceleration: 1.0,
    crossoverSpeed: 8.3,
    stopTimeSeconds: 24,
    turnaroundTimeSeconds: 100,
    parallelTrackSpacing: 2.6,
    trackClearance: 0.7,
    doorsPerCarPerSide: 4,
    carLength: 18.0,
  };
  const CERC_COMMON = {
    maxLateralAcceleration: 0.9,
    maxSlopePercentage: 4,
    crossoverSpeed: 11,
    stopTimeSeconds: 30,
    turnaroundTimeSeconds: 240,
    parallelTrackSpacing: 3.2,
    trackClearance: 0.9,
    minTurnRadius: 150,
    minStationTurnRadius: 200,
    doorsPerCarPerSide: 3,
    trainWidth: 2.94,
  };
  const TRAM_COMMON = {
    maxLateralAcceleration: 0.9,
    maxSlopePercentage: 8,
    crossoverSpeed: 5.5,
    stopTimeSeconds: 20,
    turnaroundTimeSeconds: 60,
    parallelTrackSpacing: 1.0,
    trackClearance: 0.5,
    minStationTurnRadius: 100,
    doorsPerCarPerSide: 1,
    trainWidth: 2.4,
  };

  // ---------------------------------------------------------------------------
  // TRACK TYPES (shown in the construction picker; trains reference them)
  //
  // Platform lengths (stats.minStationLength / stats.maxStationLength) are declared
  // here, on each track, and copied onto its trains. They already include the
  // STATION_MARGIN slack. checkFit() warns in the console if a train's longest set
  // no longer fits its track's maximum.
  // Per-track option:
  //   costScale - multiplies the base type's track/station costs
  // ---------------------------------------------------------------------------
  const TRACKS = [
    {
      id: ID.ibElec,
      base: ["commuter-rail"],
      name: "Iberian Gauge 3KV",
      description:
        DNU +
        "Iberian gauge (1668 mm) mainline with 3 kV DC overhead catenary. Spain's Cercanias commuter networks (Madrid, Barcelona Rodalies, Valencia, Bilbao, Sevilla, Malaga and others) and the electrified mainline. Grade crossings allowed.",
      color: "#f97316",
      catenary: true,
      gradeCrossing: true,
      stats: {
        maxSpeed: kmh(160),
        maxSpeedLocalStation: kmh(80),
        parallelTrackSpacing: 3.2,
        trackClearance: 0.9,
        minTurnRadius: 150,
        minStationLength: 42, // Civia 462 (2 cars)
        maxStationLength: 214, // 10-car Civia 465 (210 m) + margin
        minStationTurnRadius: 200,
        maxSlopePercentage: 4,
        maxLateralAcceleration: 0.9,
        crossoverSpeed: 11,
        tphLimit: 24,
        carLength: 21,
        trainWidth: 2.94,
        maxCars: 10,
      },
    },
    {
      id: ID.ibNon,
      base: ["commuter-rail"],
      name: "Iberian Gauge Non-electrified",
      description:
        DNU +
        "Iberian gauge (1668 mm) mainline without overhead wire, for diesel regional and long-distance services on the unelectrified parts of the Renfe network. Grade crossings allowed. Cheaper than electrified track and can be upgraded to Iberian Gauge 3KV with the electrify tool. Used by the Renfe Series 592 diesel units.",
      color: "#a16207",
      catenary: false,
      gradeCrossing: true,
      costScale: 0.73,
      conversions: [
        { to: ID.ibElec, costPerMeter: 3_000, stationCost: 1_500_000 },
      ],
      stats: {
        maxSpeed: kmh(160),
        maxSpeedLocalStation: kmh(80),
        parallelTrackSpacing: 3.2,
        trackClearance: 0.9,
        minTurnRadius: 150,
        minStationTurnRadius: 200,
        maxSlopePercentage: 4,
        maxLateralAcceleration: 0.9,
        minStationLength: 69, // Series 592
        maxStationLength: 214,
        crossoverSpeed: 11,
        tphLimit: 24,
        carLength: 21,
        trainWidth: 2.94,
        maxCars: 10,
      },
    },
    {
      id: ID.madWide,
      base: ["heavy-metro"],
      name: "Madrid Metro Wide Profile",
      description:
        DNU +
        "Madrid Metro wide-profile tunnels (about 2.8 m wide trains): Lines 6, 7, 8, 9, 10, 11 and 12 (MetroSur). Also usable by the narrow-profile Series 2000 and 3000. No grade crossings.",
      color: "#dc2626",
      catenary: true,
      gradeCrossing: false,
      stats: {
        minStationLength: 95, //shortest station length found in wide profile, line 10b
        maxStationLength: 118, // existing value (7000/8000 6-car sets need 112 m)
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(65),
        parallelTrackSpacing: 2.6,
        trackClearance: 0.7,
        minTurnRadius: 125,
        minStationTurnRadius: 150,
        maxSlopePercentage: 4,
        maxLateralAcceleration: 1.0,
        crossoverSpeed: 8.3,
        tphLimit: 40,
        carLength: 18,
        trainWidth: 2.8,
        maxCars: 6,
      },
    },
    {
      id: ID.madNarrow,
      base: ["heavy-metro"],
      name: "Madrid Metro Narrow Profile",
      description:
        DNU +
        "Madrid Metro narrow-profile tunnels (about 2.3 m wide trains): the historic core network, Lines 1 to 5 and the Ramal. Only the narrow-profile Series 2000 and 3000 fit. No grade crossings.",
      color: "#2563eb",
      catenary: true,
      gradeCrossing: false,
      stats: {
        minStationLength: 64,
        maxStationLength: 94,
        maxSpeed: kmh(80),
        maxSpeedLocalStation: kmh(55),
        parallelTrackSpacing: 2.0,
        trackClearance: 0.6,
        minTurnRadius: 60,
        minStationTurnRadius: 100,
        maxSlopePercentage: 4,
        maxLateralAcceleration: 1.0,
        crossoverSpeed: 8.3,
        tphLimit: 40,
        carLength: 15,
        trainWidth: 2.3,
        maxCars: 6,
      },
    },
    {
      id: ID.metre750,
      base: ["light-rail"],
      name: "Meter Gauge 750V",
      description:
        DNU +
        "Metre-gauge (1000 mm) tramways with 750 V DC overhead catenary: Valencia, Madrid ML, Málaga, Granada, Seville, Barcelona, Bilbao, Vitoria. Street running and grade crossings allowed.",
      color: "#f59e0b",
      catenary: true,
      gradeCrossing: true,
      street: true,
      stats: {
        maxSpeed: kmh(70),
        maxSpeedLocalStation: kmh(40),
        parallelTrackSpacing: 2.2,
        trackClearance: 0.5,
        minTurnRadius: 25,
        minStationTurnRadius: 100,
        maxSlopePercentage: 8,
        maxLateralAcceleration: 0.9,
        crossoverSpeed: 5.5,
        tphLimit: 40,
        carLength: 7,
        trainWidth: 2.4,
        maxCars: 7,
        minStationLength: 19, // Citadis 302 (3 modules)
        maxStationLength: 65,
      },
    },
    {
      id: ID.metre1500,
      base: ["commuter-rail"],
      name: "Meter Gauge 1.5kV",
      description:
        DNU +
        "Metre-gauge (1000 mm) suburban and regional lines with 1.5 kV DC overhead catenary: the Euskotren network in the Basque Country, the former FEVE lines in Cantabria, Asturias and the Basque Country (Cercanias Santander, Asturias, Bilbao), and FGV suburban and metro services around Valencia. Grade crossings allowed.",
      color: "#16a34a",
      catenary: true,
      gradeCrossing: true,
      stats: {
        minStationLength: 40, // shorter trains (FGV 4100/5000) must not pull the minimum down
        maxStationLength: 90, // FGV 4300 (5 cars) + margin
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(60),
        parallelTrackSpacing: 2.2,
        trackClearance: 0.7,
        minTurnRadius: 60,
        minStationTurnRadius: 120,
        maxSlopePercentage: 4,
        maxLateralAcceleration: 0.9,
        crossoverSpeed: 8.3,
        tphLimit: 36,
        carLength: 18.5,
        trainWidth: 2.65,
        maxCars: 4,
      },
    },
    {
      id: ID.metreNon,
      base: ["commuter-rail"],
      name: "Meter Gauge Non-electrified",
      description:
        DNU +
        "Metre-gauge (1000 mm) line without overhead wire, for diesel and bi-mode services: the Benidorm-Denia section of the TRAM d'Alacant (FGV), and the unelectrified former FEVE lines in Cantabria, Asturias, Galicia and Castilla y Leon. Grade crossings allowed. Cheaper than electrified track and can be upgraded to Meter Gauge 1.5kV with the electrify tool.",
      color: "#65a30d",
      catenary: false,
      gradeCrossing: true,
      costScale: 0.73, // same ratio as the Iberian electrified vs non-electrified tracks
      conversions: [
        { to: ID.metre1500, costPerMeter: 3_000, stationCost: 1_500_000 },
      ],
      stats: {
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(60),
        parallelTrackSpacing: 2.2,
        trackClearance: 0.7,
        minTurnRadius: 60,
        minStationLength: 38, // FGV 5000
        maxStationLength: 42,
        minStationTurnRadius: 120,
        maxSlopePercentage: 4,
        maxLateralAcceleration: 0.9,
        crossoverSpeed: 8.3,
        tphLimit: 30,
        carLength: 18.5,
        trainWidth: 2.65,
        maxCars: 4,
      },
    },
    {
      id: ID.bilbao,
      base: ["heavy-metro"],
      name: "Meter Gauge 1.5kV (Bilbao Metro)",
      description:
        DNU +
        "Metre-gauge (1000 mm) 1.5 kV DC overhead catenary, fully segregated metro. Bilbao Metro Lines 1 and 2. No grade crossings.",
      color: "#e11d48",
      catenary: true,
      gradeCrossing: false,
      stats: {
        minStationLength: 74, // UT600 (4 cars)
        maxStationLength: 97, // UT600 (5 cars) + margin
        maxSpeed: kmh(80),
        maxSpeedLocalStation: kmh(55),
        parallelTrackSpacing: 2.2,
        trackClearance: 0.7,
        minTurnRadius: 80,
        minStationTurnRadius: 120,
        maxSlopePercentage: 4,
        maxLateralAcceleration: 0.9,
        crossoverSpeed: 8.3,
        tphLimit: 36,
        carLength: 18.5,
        trainWidth: 2.8,
        maxCars: 5,
      },
    },
  ];

  const trackById = (id) => TRACKS.find((t) => t.id === id);

  function buildTrack(def) {
    const base = cloneBase(...def.base);
    const scale = def.costScale || 1;
    const scaled = {};
    for (const k of [
      "baseTrackCost",
      "baseStationCost",
      "trackMaintenanceCostPerMeter",
      "stationMaintenanceCostPerYear",
    ]) {
      if (typeof base.stats[k] === "number")
        scaled[k] = Math.round(base.stats[k] * scale);
    }
    const stats = {
      ...base.stats,
      ...scaled,
      operationalCostsByTrackType: undefined,
      minCars: 1,
      carsPerCarSet: 1,
      capacityPerCar: 1,
      carCost: 1_000_000_000, // safety net in case an older game build ignores invisible
      ...def.stats,
    };
    const rec = {
      ...base,
      id: def.id,
      name: def.name,
      description: def.description,
      stats,
      compatibleTrackTypes: [def.id],
      compatibleStationTrackTypes: undefined,
      appearance: {
        ...(base.appearance || {}),
        color: def.color,
        catenary: !!def.catenary,
      },
      allowAtGradeRoadCrossing: !!def.street,
      allowGradeCrossing: !!def.gradeCrossing,
      trackConversions: def.conversions || undefined,
      // Game 1.8+: hide this type from the train pickers (buy trains, route type
      // selectors) but keep it in the construction track picker.
      invisible: "train",
    };
    delete rec.canCrossRoads;
    if (def.gradeCrossing) {
      rec.gradeCrossingBaseCost = base.gradeCrossingBaseCost || 400_000;
      rec.gradeCrossingMaintenancePerDay =
        base.gradeCrossingMaintenancePerDay || 6_000;
    }
    return rec;
  }

  // ---------------------------------------------------------------------------
  // TRAIN TYPES
  // Every train type is also a track type of the same id (API rule). To keep that
  // harmless, each train copies the geometry and cost of its primary (first) track.
  // `tracks` lists every track the train can run on; the first one is primary.
  // ---------------------------------------------------------------------------
  const TRACK_FIELDS = [
    "maxLateralAcceleration",
    "maxSlopePercentage",
    "minTurnRadius",
    "minStationTurnRadius",
    "parallelTrackSpacing",
    "trackClearance",
    "crossoverSpeed",
    "baseTrackCost",
    "baseStationCost",
    "trackMaintenanceCostPerMeter",
    "stationMaintenanceCostPerYear",
    "minStationLength",
    "maxStationLength",
    "tphLimit",
  ];

  function trackNames(def) {
    return def.tracks.map((id) => trackById(id).name).join(", ");
  }

  function buildTrain(def) {
    const primary = trackById(def.tracks[0]);
    const base = cloneBase(...def.base);
    const bs = base.stats;
    const s = def.stats;
    const inherited = {};
    for (const k of TRACK_FIELDS) inherited[k] = primary.stats[k];

    // Scale per-car costs by car length relative to the base type so short tram
    // modules aren't priced like full cars.
    const lenScale = bs.carLength ? s.carLength / bs.carLength : 1;

    const stats = {
      ...bs,
      carCost: Math.round((bs.carCost || 1_500_000) * lenScale),
      carOperationalCostPerHour: Math.round(
        (bs.carOperationalCostPerHour || 30) * lenScale,
      ),
      operationalCostsByTrackType: undefined,
      ...inherited,
      ...s,
    };
    const rec = {
      ...base,
      id: def.id,
      name: def.name,
      description: `${def.description} Compatible tracks: ${trackNames(def)}.`,
      stats,
      compatibleTrackTypes: [def.id, ...def.tracks],
      compatibleStationTrackTypes: undefined,
      appearance: {
        ...(base.appearance || {}),
        color: def.color,
        roofStyle: def.roofStyle || "rounded",
        catenary: def.catenary !== false,
      },
      allowAtGradeRoadCrossing: !!primary.street,
      allowGradeCrossing: !!primary.gradeCrossing,
      trackConversions: undefined,
      // Game 1.8+: hide this type's own track from the construction track picker
      // (and track types key) but keep it in the train pickers.
      invisible: "track",
    };
    delete rec.canCrossRoads;
    if (primary.gradeCrossing) {
      rec.gradeCrossingBaseCost = base.gradeCrossingBaseCost || 400_000;
      rec.gradeCrossingMaintenancePerDay =
        base.gradeCrossingMaintenancePerDay || 6_000;
    }
    return rec;
  }

  const TRAINS = [
    // ================= MADRID METRO =================
    {
      id: ID.m2000,
      base: ["heavy-metro"],
      tracks: [ID.madNarrow, ID.madWide],
      name: "Madrid Metro Series 2000 (Narrow)",
      description: "CAF/Alstom 2000A/2000B narrow-profile family.",
      color: "#2563eb",
      roofStyle: "boxy",
      stats: {
        ...METRO_NARROW,
        maxSpeed: kmh(70),
        maxSpeedLocalStation: kmh(50),
        maxAcceleration: 1.0,
        maxDeceleration: 1.1,
        capacityPerCar: 125,
        carsPerCarSet: 2,
        tphLimit: 40,
        defaultCars: 6,
      },
    },
    {
      id: ID.m3000,
      base: ["heavy-metro"],
      tracks: [ID.madNarrow, ID.madWide],
      name: "Madrid Metro Series 3000 (Narrow)",
      description: "CAF 3000 narrow-profile family, four or six-car sets.",
      color: "#1d4ed8",
      roofStyle: "boxy",
      stats: {
        ...METRO_NARROW,
        maxSpeed: kmh(80),
        maxSpeedLocalStation: kmh(55),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        capacityPerCar: 135,
        tphLimit: 40,
        defaultCars: 4,
      },
    },
    {
      id: ID.m7000,
      base: ["heavy-metro"],
      tracks: [ID.madWide],
      name: "Madrid Metro Series 7000 (Wide)",
      description: "CAF 7000 wide-profile family. Six-car sets only.",
      color: "#dc2626",
      roofStyle: "boxy",
      stats: {
        ...METRO_WIDE,
        maxSpeed: kmh(90),
        maxSpeedLocalStation: kmh(60),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        capacityPerCar: 165,
        minCars: 6,
        maxCars: 6,
        carsPerCarSet: 6,
        defaultCars: 6,
        tphLimit: 40,
      },
    },
    {
      id: ID.m8000,
      base: ["heavy-metro"],
      tracks: [ID.madWide],
      name: "Madrid Metro Series 8000 (Wide)",
      description:
        "CAF 8000 wide-profile family, 3 to 6 car sets (3-4 on L8/L10B/L12, 6 on L6).",
      color: "#b91c1c",
      roofStyle: "boxy",
      stats: {
        ...METRO_WIDE,
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(65),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        capacityPerCar: 175,
        minCars: 3,
        maxCars: 6,
        carsPerCarSet: 1,
        defaultCars: 4,
        tphLimit: 40,
      },
    },

    // ================= METRE GAUGE 1.5 kV (EUSKADI / FEVE / FGV) =================
    {
      id: ID.eusko900,
      base: ["commuter-rail"],
      tracks: [ID.metre1500, ID.bilbao],
      name: "Euskotren Series 900",
      description: "CAF metre-gauge EMU family. 3 or 4 car sets.",
      color: "#16a34a",
      stats: {
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(60),
        maxAcceleration: 1.0,
        maxDeceleration: 1.1,
        maxLateralAcceleration: 0.9,
        maxSlopePercentage: 4,
        crossoverSpeed: 8.3,
        stopTimeSeconds: 25,
        turnaroundTimeSeconds: 150,
        minTurnRadius: 60,
        minStationTurnRadius: 120,
        parallelTrackSpacing: 2.2,
        trackClearance: 0.7,
        doorsPerCarPerSide: 3,
        minCars: 3,
        maxCars: 4,
        carsPerCarSet: 1,
        defaultCars: 3,
        carLength: 18.5,
        trainWidth: 2.65,
        capacityPerCar: 135,
        tphLimit: 30,
      },
    },
    {
      id: ID.renfe436,
      base: ["commuter-rail"],
      tracks: [ID.metre1500],
      name: "Renfe Series 436 (FEVE)",
      description:
        "CAF metre-gauge EMU for the former FEVE network. Two-car sets.",
      color: "#15803d",
      stats: {
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(60),
        maxAcceleration: 0.9,
        maxDeceleration: 1.0,
        maxLateralAcceleration: 0.9,
        maxSlopePercentage: 4,
        crossoverSpeed: 8.3,
        stopTimeSeconds: 25,
        turnaroundTimeSeconds: 150,
        minTurnRadius: 60,
        minStationTurnRadius: 120,
        parallelTrackSpacing: 2.2,
        trackClearance: 0.7,
        doorsPerCarPerSide: 2,
        minCars: 2,
        maxCars: 2,
        carsPerCarSet: 2,
        defaultCars: 2,
        carLength: 20,
        trainWidth: 2.65,
        capacityPerCar: 100,
        tphLimit: 24,
      },
    },
    {
      id: ID.fgv4300,
      base: ["light-rail"],
      tracks: [ID.metre1500],
      name: "FGV Series 4300",
      description: "Light rail / light metro vehicle used in Valencia.",
      color: "#0284c7",
      stats: {
        ...TRAM_COMMON,
        maxSpeed: kmh(90),
        maxSpeedLocalStation: kmh(50),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        minTurnRadius: 40,
        maxSlopePercentage: 6,
        minCars: 4,
        maxCars: 5,
        carsPerCarSet: 1,
        defaultCars: 4,
        parallelTrackSpacing: 2.0,
        doorsPerCarPerSide: 2,
        carLength: 14,
        capacityPerCar: 90,
        tphLimit: 36,
      },
    },

    // ================= BILBAO METRO =================
    {
      id: ID.bilbaoUT600,
      base: ["heavy-metro"],
      tracks: [ID.bilbao],
      name: "Bilbao Metro UT600",
      description: "CAF Bilbao Metro 600-series family. Four or five car sets.",
      color: "#e11d48",
      roofStyle: "boxy",
      stats: {
        maxSpeed: kmh(80),
        maxSpeedLocalStation: kmh(55),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        maxLateralAcceleration: 0.9,
        maxSlopePercentage: 4,
        crossoverSpeed: 8.3,
        stopTimeSeconds: 24,
        turnaroundTimeSeconds: 100,
        minTurnRadius: 80,
        minStationTurnRadius: 120,
        parallelTrackSpacing: 2.2,
        trackClearance: 0.7,
        doorsPerCarPerSide: 3,
        minCars: 4,
        maxCars: 5,
        carsPerCarSet: 1,
        defaultCars: 4,
        carLength: 18.5,
        trainWidth: 2.8,
        capacityPerCar: 150,
        tphLimit: 36,
      },
    },

    // ================= TRAMS (METRE GAUGE, 750 V) =================
    {
      id: ID.urbos3,
      base: ["light-rail"],
      tracks: [ID.metre750],
      name: "CAF Urbos 3",
      description:
        "Low-floor CAF tram, 3-7 modules. Zaragoza, Sevilla, Málaga, Granada, Murcia, Vitoria-Gasteiz, Tenerife.",
      color: "#f59e0b",
      stats: {
        ...TRAM_COMMON,
        maxSpeed: kmh(70),
        maxSpeedLocalStation: kmh(40),
        maxAcceleration: 1.1,
        maxDeceleration: 1.3,
        minTurnRadius: 25,
        minCars: 3,
        maxCars: 7,
        carsPerCarSet: 1,
        defaultCars: 5,
        carLength: 6.5,
        capacityPerCar: 40,
        tphLimit: 40,
      },
    },
    {
      id: ID.citadis302,
      base: ["light-rail"],
      tracks: [ID.metre750],
      name: "Citadis 302",
      description:
        "Alstom low-floor tram, 3-7 modules. Barcelona, Tenerife, Parla, Vitoria-Gasteiz, Madrid Metro Ligero.",
      color: "#d97706",
      stats: {
        ...TRAM_COMMON,
        maxSpeed: kmh(70),
        maxSpeedLocalStation: kmh(40),
        maxAcceleration: 1.1,
        maxDeceleration: 1.3,
        minTurnRadius: 25,
        minCars: 3,
        maxCars: 7,
        carsPerCarSet: 1,
        defaultCars: 5,
        carLength: 6.4,
        capacityPerCar: 43,
        tphLimit: 40,
      },
    },
    {
      id: ID.fgv4200,
      base: ["light-rail"],
      tracks: [ID.metre750],
      name: "FGV Series 4200",
      description:
        "Bombardier Flexity Outlook family. Regular tram used in Valencia and Alicante.",
      color: "#0ea5e9",
      stats: {
        ...TRAM_COMMON,
        maxSpeed: kmh(70),
        maxSpeedLocalStation: kmh(40),
        maxAcceleration: 1.0,
        maxDeceleration: 1.2,
        minTurnRadius: 25,
        minCars: 5,
        maxCars: 5,
        carsPerCarSet: 5,
        defaultCars: 5,
        carLength: 7.2,
        capacityPerCar: 50,
        tphLimit: 36,
      },
    },

    // ================= CERCANÍAS (IBERIAN GAUGE, 3 kV) =================
    {
      id: ID.civia465,
      base: ["commuter-rail"],
      tracks: [ID.ibElec],
      name: "Civia 465",
      description: "CAF/Alstom Civia family. Five cars single, ten coupled.",
      color: "#ea580c",
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(120),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 1.0,
        maxDeceleration: 1.0,
        minCars: 5,
        maxCars: 10,
        carsPerCarSet: 5,
        defaultCars: 5,
        carLength: 21,
        capacityPerCar: 190,
        tphLimit: 24,
      },
    },
    {
      id: ID.civia464,
      base: ["commuter-rail"],
      tracks: [ID.ibElec],
      name: "Civia 464",
      description: "CAF/Alstom Civia family. Four cars single, eight coupled.",
      color: "#f97316",
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(120),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 1.0,
        maxDeceleration: 1.0,
        minCars: 4,
        maxCars: 8,
        carsPerCarSet: 4,
        defaultCars: 4,
        carLength: 21,
        capacityPerCar: 190,
        tphLimit: 24,
      },
    },
    {
      id: ID.civia463,
      base: ["commuter-rail"],
      tracks: [ID.ibElec],
      name: "Civia 463",
      description: "CAF/Alstom Civia family. Three cars single, six coupled.",
      color: "#fb923c",
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(120),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 1.0,
        maxDeceleration: 1.0,
        minCars: 3,
        maxCars: 6,
        carsPerCarSet: 3,
        defaultCars: 3,
        carLength: 21,
        capacityPerCar: 190,
        tphLimit: 24,
      },
    },
    {
      id: ID.civia462,
      base: ["commuter-rail"],
      tracks: [ID.ibElec],
      name: "Civia 462",
      description: "CAF/Alstom Civia family. Two cars single, four coupled.",
      color: "#fdba74",
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(120),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 1.0,
        maxDeceleration: 1.0,
        minCars: 2,
        maxCars: 4,
        carsPerCarSet: 2,
        defaultCars: 2,
        carLength: 21,
        capacityPerCar: 190,
        tphLimit: 24,
      },
    },
    {
      id: ID.renfe446,
      base: ["commuter-rail"],
      tracks: [ID.ibElec],
      name: "Renfe Series 446",
      description:
        "CAF/MACOSA 446 three-car EMU (76 m), Madrid, Sevilla, San Sebastian and Bilbao Cercanias. Three-car sets, 6 coupled.",
      color: "#b45309",
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 0.8,
        maxDeceleration: 0.9,
        trainWidth: 2.94,
        minCars: 3,
        maxCars: 6,
        carsPerCarSet: 3,
        defaultCars: 3,
        carLength: 25.33,
        capacityPerCar: 230,
        doorsPerCarPerSide: 3,
        tphLimit: 24,
      },
    },
    {
      id: ID.renfe447,
      base: ["commuter-rail"],
      tracks: [ID.ibElec],
      name: "Renfe Series 447",
      description:
        "Alstom/CAF 447 three-car EMU, Barcelona and Valencia. Three cars single, six coupled.",
      color: "#c2410c",
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(120),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 0.9,
        maxDeceleration: 1.0,
        trainWidth: 2.94,
        minCars: 3,
        maxCars: 6,
        carsPerCarSet: 3,
        defaultCars: 3,
        carLength: 25.33,
        capacityPerCar: 230,
        doorsPerCarPerSide: 3,
        tphLimit: 24,
      },
    },
    {
      id: ID.renfe453,
      base: ["commuter-rail"],
      tracks: [ID.ibElec],
      name: "Renfe Series 453",
      description:
        "Stadler KISS-derived EMU: single-deck end cars, double-deck middle cars. Modular trains with either 4 or 8 cars available (T100/T200 configs).",
      color: "#9a3412",
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(160),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 1.0,
        maxDeceleration: 1.1,
        trainWidth: 2.9,
        minCars: 4,
        maxCars: 8,
        carsPerCarSet: 4,
        defaultCars: 4,
        carLength: 24,
        capacityPerCar: 230,
        tphLimit: 24,
      },
    },

    {
      id: ID.renfe592,
      base: ["commuter-rail-diesel", "commuter-rail"],
      tracks: [ID.ibNon, ID.ibElec],
      name: "Renfe Series 592",
      description:
        "Macosa/Ateinsa diesel-hydraulic DMU (140 km/h), regional and Cercanias services on unelectrified Renfe lines. Three-car sets only.",
      color: "#78350f",
      catenary: false,
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(140),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 0.6,
        maxDeceleration: 0.9,
        trainWidth: 2.86,
        minCars: 3,
        maxCars: 3,
        carsPerCarSet: 3,
        defaultCars: 3,
        carLength: 22.93,
        capacityPerCar: 130,
        doorsPerCarPerSide: 2,
        tphLimit: 24,
      },
    },

    // ================= FGV TRAM-TRAINS (ALICANTE) =================
    {
      // Specs: vialibre-ffe / Wikipedia. Vossloh tram-train, 37.01 m, 3 articulated
      // modules, 2.55 m wide, 100 km/h, 309-315 passengers (98 seated). Doors and
      // acceleration are not published: estimates.
      id: ID.fgv4100,
      base: ["light-rail"],
      tracks: [ID.metre750],
      name: "FGV Series 4100",
      description:
        "Vossloh electric tram-train (37 m), TRAM d'Alacant. Three-module sets only.",
      color: "#0369a1",
      stats: {
        ...TRAM_COMMON,
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(50),
        maxAcceleration: 1.0,
        maxDeceleration: 1.1,
        minTurnRadius: 25,
        maxSlopePercentage: 6,
        parallelTrackSpacing: 2.0,
        trainWidth: 2.55,
        minCars: 3,
        maxCars: 3,
        carsPerCarSet: 3,
        defaultCars: 3,
        carLength: 12.34,
        capacityPerCar: 105,
        doorsPerCarPerSide: 2,
        tphLimit: 36,
      },
    },
    {
      // Specs: Urban Transport Magazine / Wikipedia. Stadler (ex-Vossloh) bi-mode
      // tram-train, 37.51 m, 2.55 m wide, 100 km/h, 303 passengers (100 seated),
      // 750 V DC + 2 x 390 kW diesel packs. Doors/acceleration: estimates.
      id: ID.fgv5000,
      base: ["light-rail"],
      tracks: [ID.metreNon, ID.metre1500, ID.metre750], // every metre-gauge track except Bilbao Metro
      name: "FGV Series 5000",
      description:
        "Stadler bi-mode (diesel/electric) tram-train (37.5 m) for the Alicante-Denia line of the TRAM d'Alacant. Three-module sets only.",
      color: "#0e7490",
      stats: {
        ...TRAM_COMMON,
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(50),
        maxAcceleration: 0.9,
        maxDeceleration: 1.1,
        minTurnRadius: 25,
        maxSlopePercentage: 6,
        parallelTrackSpacing: 2.0,
        trainWidth: 2.55,
        minCars: 3,
        maxCars: 3,
        carsPerCarSet: 3,
        defaultCars: 3,
        carLength: 12.5,
        capacityPerCar: 101,
        doorsPerCarPerSide: 2,
        tphLimit: 36,
      },
    },
  ];

  // ---------------------------------------------------------------------------
  // Fit check: warn if a train's longest set (maxCars x carLength + margin) is
  // longer than the maximum platform of any track it can use.
  // ---------------------------------------------------------------------------
  function checkFit() {
    for (const t of TRAINS) {
      const longest = t.stats.maxCars * t.stats.carLength + STATION_MARGIN;
      for (const trackId of t.tracks) {
        const track = trackById(trackId);
        const max = track.stats.maxStationLength;
        if (longest > max + 1e-9)
          console.warn(
            TAG,
            `${t.name}: longest set needs ${longest} m but ${track.name} allows at most ${max} m`,
          );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Register: tracks first, then trains
  // ---------------------------------------------------------------------------
  try {
    checkFit();
    for (const t of TRACKS) api.trains.registerTrainType(buildTrack(t));
    for (const t of TRAINS) api.trains.registerTrainType(buildTrain(t));
    console.log(
      TAG,
      `registered ${TRACKS.length} track types and ${TRAINS.length} train types`,
    );
  } catch (err) {
    console.error(TAG, "registration failed:", err);
  }

  let notified = false;
  api.hooks.onMapReady(() => {
    if (notified) return;
    notified = true;
    api.ui.showNotification(
      `Spain Trains loaded: ${TRAINS.length} train types and ${TRACKS.length} track types available`,
      "success",
    );
  });
  api.hooks.onGameEnd(() => {
    notified = false;
  });
})();
