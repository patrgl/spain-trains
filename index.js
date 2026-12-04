(function () {
  const api = window.SubwayBuilderAPI;
  const TAG = "[Spain Trains]";

  if (!api || !api.trains) {
    console.error(TAG, "SubwayBuilderAPI.trains not found");
    return;
  }

  const kmh = (v) => v / 3.6; // km/h -> m/s
  const STATION_MARGIN = 4; // m of slack so the longest train fits at the max platform length

  // Used only if a built-in base type is missing. Values taken from the docs' light-rail example.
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

  function cloneBase(id) {
    const t = api.trains.getTrainType(id);
    return t
      ? JSON.parse(JSON.stringify(t))
      : JSON.parse(JSON.stringify(FALLBACK));
  }

  /**
   * def: { base, id, name, description, color, roofStyle?, compat[], stats{}, stationMax,
   *        street?, gradeCrossing? }
   */
  function build(def) {
    const base = cloneBase(def.base);
    const bs = base.stats;
    const s = def.stats;

    // Scale per-car costs by car length relative to the base type so short tram modules aren't priced like full cars.
    const lenScale = bs.carLength ? s.carLength / bs.carLength : 1;

    const stats = {
      ...bs,
      carCost: Math.round((bs.carCost || 1_500_000) * lenScale),
      carOperationalCostPerHour: Math.round(
        (bs.carOperationalCostPerHour || 30) * lenScale,
      ),
      operationalCostsByTrackType: undefined,
      ...s,
      minStationLength:
        s.minStationLength ?? Math.round(s.minCars * s.carLength),
      maxStationLength: def.stationMax + STATION_MARGIN,
    };

    const record = {
      ...base,
      id: def.id,
      name: def.name,
      description: def.description,
      stats,
      appearance: {
        ...(base.appearance || {}),
        color: def.color,
        roofStyle: def.roofStyle || "rounded",
        catenary: true,
      },
      compatibleTrackTypes: [def.id, ...def.compat.filter((c) => c !== def.id)],
      trackConversions: undefined,
      allowAtGradeRoadCrossing: !!def.street,
      allowGradeCrossing: !!def.gradeCrossing,
    };
    delete record.canCrossRoads;

    if (def.gradeCrossing) {
      record.gradeCrossingBaseCost = base.gradeCrossingBaseCost || 400_000;
      record.gradeCrossingMaintenancePerDay =
        base.gradeCrossingMaintenancePerDay || 6_000;
    }
    return record;
  }

  // ---------------------------------------------------------------- IDs
  const ID = {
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
    fgv4200: "es-fgv-4200",
    fgv4300: "es-fgv-4300",
    bilbaoUT600: "es-bilbao-metro-ut600",
  };

  // ---------------------------------------------------------------- Compatibility groups
  const NARROW = [ID.m2000, ID.m3000];
  const WIDE = [ID.m7000, ID.m8000];
  const NARROW_COMPAT = [...NARROW, ...WIDE]; // narrow stock may run on wide track
  const WIDE_COMPAT = [...WIDE]; // wide stock may NOT run on narrow track
  const METRE = [ID.eusko900, ID.renfe436];
  const TRAMS_STD = [ID.urbos3, ID.citadis302];
  const CERC = [
    ID.civia465,
    ID.civia464,
    ID.civia463,
    ID.civia462,
    ID.renfe447,
    ID.renfe453,
  ];

  // Shared max platform lengths (m)
  const NARROW_PLATFORM = 90; // 6 x 15.0 m (Series 3000 six-car set)
  const WIDE_PLATFORM = 114; // 6 x 19.0 m
  const CERC_PLATFORM = 210; // two coupled Civia 465 (2 x ~105 m)
  const METRE_PLATFORM = 74; // 4 x 18.5 m Euskotren 900
  const TRAM_PLATFORM = 46;

  // Common stat blocks
  const METRO_NARROW = {
    trainWidth: 2.3,
    minTurnRadius: 60,
    minStationTurnRadius: 100,
    maxSlopePercentage: 4,
    maxLateralAcceleration: 1.0,
    minStationLength: 65,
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
    doorsPerCarPerSide: 3,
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

  const defs = [
    // ================= MADRID METRO – NARROW =================
    {
      base: "heavy-metro",
      id: ID.m2000,
      name: "Madrid Metro Series 2000 (Narrow)",
      description:
        "CAF/Alstom 2000A/2000B narrow-profile family. Runs on narrow and wide profile track.",
      color: "#2563eb",
      roofStyle: "boxy",
      compat: NARROW_COMPAT,
      stationMax: NARROW_PLATFORM,
      stats: {
        ...METRO_NARROW,
        maxSpeed: kmh(70),
        maxSpeedLocalStation: kmh(50),
        maxAcceleration: 1.0,
        maxDeceleration: 1.1,
        capacityPerCar: 125,
        tphLimit: 40,
      },
    },
    {
      base: "heavy-metro",
      id: ID.m3000,
      name: "Madrid Metro Series 3000 (Narrow)",
      description:
        "CAF 3000 narrow-profile family, six-car sets. Runs on narrow and wide profile track.",
      color: "#1d4ed8",
      roofStyle: "boxy",
      compat: NARROW_COMPAT,
      stationMax: NARROW_PLATFORM,
      stats: {
        ...METRO_NARROW,
        maxSpeed: kmh(80),
        maxSpeedLocalStation: kmh(55),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        capacityPerCar: 135,
        tphLimit: 40,
      },
    },

    // ================= MADRID METRO – WIDE =================
    {
      base: "heavy-metro",
      id: ID.m7000,
      name: "Madrid Metro Series 7000 (Wide)",
      description: "CAF 7000 wide-profile family. Six-car sets only.",
      color: "#dc2626",
      roofStyle: "boxy",
      compat: WIDE_COMPAT,
      stationMax: WIDE_PLATFORM,
      stats: {
        ...METRO_WIDE,
        maxSpeed: kmh(90),
        maxSpeedLocalStation: kmh(60),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        capacityPerCar: 165,
        minStationLength: 115, // m, example value
        minCars: 6,
        maxCars: 6,
        carsPerCarSet: 6,
        defaultCars: 6,
        tphLimit: 40,
      },
    },
    {
      base: "heavy-metro",
      id: ID.m8000,
      name: "Madrid Metro Series 8000 (Wide)",
      description:
        "CAF 8000 wide-profile family, 3 to 6 car sets (3-4 on L8/L10B/L12, 6 on L6).",
      color: "#b91c1c",
      roofStyle: "boxy",
      compat: WIDE_COMPAT,
      stationMax: WIDE_PLATFORM,
      stats: {
        ...METRO_WIDE,
        maxSpeed: kmh(100),
        maxSpeedLocalStation: kmh(65),
        maxAcceleration: 1.1,
        maxDeceleration: 1.2,
        capacityPerCar: 175,
        minCars: 3,
        maxCars: 6,
        minStationLength: 90,
        carsPerCarSet: 1,
        defaultCars: 4,
        tphLimit: 40,
      },
    },

    // ================= METRE GAUGE (EUSKADI / FEVE) =================
    {
      base: "commuter-rail",
      id: ID.eusko900,
      name: "Euskotren Series 900",
      description: "CAF metre-gauge EMU family. 3 or 4 car sets.",
      color: "#16a34a",
      compat: [...METRE, ID.bilbaoUT600],
      stationMax: METRE_PLATFORM,
      gradeCrossing: true,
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
      base: "commuter-rail",
      id: ID.renfe436,
      name: "Renfe Series 436 (FEVE)",
      description:
        "CAF metre-gauge EMU for the former FEVE network. Two-car sets.",
      color: "#15803d",
      compat: METRE,
      stationMax: METRE_PLATFORM,
      gradeCrossing: true,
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
      base: "heavy-metro",
      id: ID.bilbaoUT600,
      name: "Bilbao Metro UT600",
      description: "CAF Bilbao Metro 600-series family. Four or five car sets.",
      color: "#e11d48",
      roofStyle: "boxy",
      compat: [],
      stationMax: 93,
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

    // ================= TRAMS (STANDARD GAUGE) =================
    {
      base: "light-rail",
      id: ID.urbos3,
      name: "CAF Urbos 3",
      description:
        "Low-floor CAF tram, 3-7 modules. Zaragoza, Sevilla, Málaga, Granada, Murcia, Vitoria-Gasteiz, Tenerife.",
      color: "#f59e0b",
      compat: TRAMS_STD,
      stationMax: TRAM_PLATFORM,
      street: true,
      gradeCrossing: true,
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
      base: "light-rail",
      id: ID.citadis302,
      name: "Citadis 302",
      description:
        "Alstom low-floor tram, 3-7 modules. Barcelona (Trambaix/Trambesòs), Tenerife, Parla, Vitoria-Gasteiz, Madrid Metro Ligero.",
      color: "#d97706",
      compat: TRAMS_STD,
      stationMax: TRAM_PLATFORM,
      street: true,
      gradeCrossing: true,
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

    // ================= FGV (METRE GAUGE, VALENCIA/ALICANTE) =================
    {
      base: "light-rail",
      id: ID.fgv4200,
      name: "FGV Series 4200",
      compat: [],
      description:
        "Bombardier Flexity Outlook family. Regular tram used in Valencia and Alicante.",
      color: "#0ea5e9",
      stationMax: 36,
      street: true,
      gradeCrossing: true,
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
    {
      base: "light-rail",
      id: ID.fgv4300,
      name: "FGV Series 4300",
      description: "Light rail / light metro vehicle used in Valencia.",
      compat: [],
      color: "#0284c7",
      stationMax: 86,
      gradeCrossing: true,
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
        defaultCars: 5,
        parallelTrackSpacing: 2.0,
        doorsPerCarPerSide: 3,
        carLength: 14,
        minStationLength: 60,
        capacityPerCar: 90,
        tphLimit: 36,
      },
    },

    // ================= CERCANÍAS (IBERIAN GAUGE) =================
    {
      base: "commuter-rail",
      id: ID.civia465,
      name: "Civia 465",
      description: "CAF/Alstom Civia family. Five cars single, ten coupled.",
      color: "#ea580c",
      compat: CERC,
      stationMax: CERC_PLATFORM,
      gradeCrossing: true,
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
      base: "commuter-rail",
      id: ID.civia464,
      name: "Civia 464",
      description: "CAF/Alstom Civia family. Four cars single, eight coupled.",
      color: "#f97316",
      compat: CERC,
      stationMax: CERC_PLATFORM,
      gradeCrossing: true,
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
      base: "commuter-rail",
      id: ID.civia463,
      name: "Civia 463",
      description: "CAF/Alstom Civia family. Three cars single, six coupled.",
      color: "#fb923c",
      compat: CERC,
      stationMax: CERC_PLATFORM,
      gradeCrossing: true,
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
      base: "commuter-rail",
      id: ID.civia462,
      name: "Civia 462",
      description: "CAF/Alstom Civia family. Two cars single, four coupled.",
      color: "#fdba74",
      compat: CERC,
      stationMax: CERC_PLATFORM,
      gradeCrossing: true,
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
      base: "commuter-rail",
      id: ID.renfe447,
      name: "Renfe Series 447",
      description:
        "Alstom/CAF 447 three-car EMU, Barcelona and Valencia. Three cars single, six coupled.",
      color: "#c2410c",
      compat: CERC,
      stationMax: CERC_PLATFORM,
      gradeCrossing: true,
      stats: {
        ...CERC_COMMON,
        maxSpeed: kmh(120),
        maxSpeedLocalStation: kmh(80),
        maxAcceleration: 0.9,
        maxDeceleration: 1.0,
        trainWidth: 2.9,
        minCars: 3,
        maxCars: 6,
        carsPerCarSet: 3,
        defaultCars: 3,
        carLength: 22,
        capacityPerCar: 215,
        tphLimit: 24,
      },
    },
    {
      base: "commuter-rail",
      id: ID.renfe453,
      name: "Renfe Series 453",
      description:
        "Stadler KISS-derived EMU: single-deck end cars, double-deck middle cars. Four cars single, eight coupled.",
      color: "#9a3412",
      compat: CERC,
      stationMax: CERC_PLATFORM,
      gradeCrossing: true,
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
  ];

  // ---------------------------------------------------------------- Register
  try {
    for (const def of defs) {
      api.trains.registerTrainType(build(def));
    }
    console.log(TAG, `registered ${defs.length} train types`);
  } catch (err) {
    console.error(TAG, "registration failed:", err);
  }

  let notified = false;
  api.hooks.onMapReady(() => {
    if (notified) return;
    notified = true;
    api.ui.showNotification(
      "Spain Trains loaded: 17 train types available",
      "success",
    );
  });
  api.hooks.onGameEnd(() => {
    notified = false;
  });
})();
