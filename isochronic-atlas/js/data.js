/* ============================================================
 * HOROLOGIUM — travel dataset
 *
 * All figures are real, curated from published schedules and
 * operator data (2024–2025). See README.md for sources and the
 * calibration of the flight block-time model.
 *
 * Airports: [iata, lon, lat, tier]
 *   tier 1 = intercontinental hub, 2 = major international,
 *   tier 3 = regional. Tiers gate which direct routes exist.
 * ============================================================ */
(function (global) {
  'use strict';

  const AIRPORTS = [
    // --- North America ---
    ['ATL', -84.43, 33.64, 1], ['ORD', -87.90, 41.97, 1], ['DFW', -97.04, 32.90, 1],
    ['DEN', -104.67, 39.86, 1], ['JFK', -73.78, 40.64, 1], ['LAX', -118.41, 33.94, 1],
    ['SFO', -122.38, 37.62, 1], ['SEA', -122.31, 47.45, 1], ['MIA', -80.29, 25.79, 1],
    ['IAH', -95.34, 29.98, 1], ['EWR', -74.17, 40.69, 2], ['LGA', -73.87, 40.78, 3],
    ['BOS', -71.01, 42.36, 2], ['PHL', -75.24, 39.87, 2], ['IAD', -77.46, 38.95, 2],
    ['DCA', -77.04, 38.85, 3], ['CLT', -80.94, 35.21, 2], ['MCO', -81.31, 28.43, 2],
    ['MSP', -93.22, 44.88, 2], ['DTW', -83.35, 42.21, 2], ['PHX', -112.01, 33.43, 2],
    ['LAS', -115.15, 36.08, 2], ['SLC', -111.98, 40.79, 2], ['SAN', -117.19, 32.73, 3],
    ['PDX', -122.60, 45.59, 3], ['STL', -90.37, 38.75, 3], ['MCI', -94.71, 39.30, 3],
    ['BNA', -86.68, 36.12, 3], ['AUS', -97.67, 30.19, 3], ['MSY', -90.26, 29.99, 3],
    ['MDW', -87.75, 41.79, 3], ['HNL', -157.92, 21.32, 2], ['ANC', -149.99, 61.17, 2],
    ['FAI', -147.86, 64.82, 3], ['YVR', -123.18, 49.19, 1], ['YYZ', -79.63, 43.68, 1],
    ['YUL', -73.74, 45.47, 2], ['YYC', -114.01, 51.11, 2], ['YEG', -113.58, 53.31, 3],
    ['YWG', -97.24, 49.91, 3], ['YHZ', -63.51, 44.88, 3], ['YYT', -52.75, 47.62, 3],
    ['YZF', -114.44, 62.46, 3], ['YFB', -68.56, 63.76, 3], ['GOH', -51.68, 64.19, 3],
    ['MEX', -99.07, 19.44, 1], ['CUN', -86.87, 21.04, 2], ['GDL', -103.31, 20.52, 2],
    ['MTY', -100.11, 25.78, 2], ['TIJ', -116.97, 32.54, 3],
    ['HAV', -82.41, 22.99, 2], ['SJU', -66.00, 18.44, 2], ['PTY', -79.38, 9.07, 1],
    ['SJO', -84.21, 9.99, 3], ['GUA', -90.53, 14.58, 3], ['SAL', -89.06, 13.44, 3],
    // --- South America ---
    ['GRU', -46.47, -23.43, 1], ['CGH', -46.66, -23.63, 3], ['GIG', -43.25, -22.81, 2],
    ['BSB', -47.92, -15.87, 2], ['SSA', -38.32, -12.91, 3], ['REC', -34.92, -8.13, 3],
    ['FOR', -38.53, -3.78, 3], ['MAO', -60.05, -3.04, 2], ['BEL', -48.48, -1.38, 3],
    ['POA', -51.17, -29.99, 3], ['EZE', -58.54, -34.82, 1], ['AEP', -58.42, -34.56, 3],
    ['SCL', -70.79, -33.39, 1], ['LIM', -77.11, -12.02, 1], ['BOG', -74.15, 4.70, 1],
    ['MDE', -75.43, 6.16, 3], ['UIO', -78.36, -0.13, 2], ['GYE', -79.88, -2.16, 3],
    ['CCS', -67.01, 10.60, 2], ['MVD', -56.03, -34.84, 3], ['ASU', -57.52, -25.24, 3],
    ['LPB', -68.19, -16.51, 3], ['VVI', -63.14, -17.64, 2], ['CUZ', -71.94, -13.54, 3],
    ['PUQ', -70.85, -53.00, 3], ['USH', -68.30, -54.84, 3], ['IPC', -109.42, -27.16, 3],
    // --- Europe ---
    ['LHR', -0.45, 51.47, 1], ['LGW', -0.18, 51.15, 2], ['STN', 0.24, 51.89, 3],
    ['LCY', 0.06, 51.51, 3], ['MAN', -2.27, 53.36, 2], ['EDI', -3.37, 55.95, 3],
    ['GLA', -4.43, 55.87, 3], ['DUB', -6.27, 53.42, 2],
    ['CDG', 2.55, 49.01, 1], ['ORY', 2.38, 48.73, 2], ['NCE', 7.22, 43.66, 3],
    ['LYS', 5.08, 45.73, 3], ['TLS', 1.37, 43.63, 3], ['MRS', 5.22, 43.44, 3],
    ['BOD', -0.72, 44.83, 3], ['AMS', 4.76, 52.31, 1], ['BRU', 4.48, 50.90, 2],
    ['FRA', 8.57, 50.03, 1], ['MUC', 11.79, 48.35, 1], ['BER', 13.50, 52.36, 2],
    ['HAM', 9.99, 53.63, 3], ['DUS', 6.77, 51.29, 2], ['CGN', 7.14, 50.87, 3],
    ['ZRH', 8.55, 47.46, 1], ['GVA', 6.11, 46.24, 2], ['VIE', 16.57, 48.11, 2],
    ['PRG', 14.26, 50.10, 2], ['BUD', 19.26, 47.43, 2], ['WAW', 20.97, 52.17, 2],
    ['KRK', 19.78, 50.08, 3], ['LIS', -9.13, 38.77, 2], ['OPO', -8.68, 41.24, 3],
    ['MAD', -3.57, 40.49, 1], ['BCN', 2.08, 41.30, 2], ['AGP', -4.50, 36.67, 3],
    ['FCO', 12.25, 41.80, 1], ['MXP', 8.73, 45.63, 2], ['LIN', 9.28, 45.45, 3],
    ['VCE', 12.35, 45.51, 3], ['NAP', 14.29, 40.88, 3], ['ATH', 23.94, 37.94, 2],
    ['SKG', 22.97, 40.52, 3], ['IST', 28.74, 41.26, 1], ['SAW', 29.32, 40.90, 2],
    ['OTP', 26.10, 44.57, 2], ['SOF', 23.40, 42.70, 3], ['BEG', 20.31, 44.82, 3],
    ['ZAG', 16.07, 45.74, 3], ['CPH', 12.66, 55.62, 1], ['ARN', 17.92, 59.65, 2],
    ['OSL', 11.10, 60.19, 2], ['HEL', 24.96, 60.32, 2], ['KEF', -22.61, 63.99, 2],
    ['RIX', 23.97, 56.92, 3], ['VNO', 25.29, 54.63, 3], ['TLL', 24.83, 59.41, 3],
    ['SVO', 37.41, 55.97, 1], ['DME', 37.91, 55.41, 2], ['LED', 30.26, 59.80, 2],
    ['KZN', 49.28, 55.61, 3], ['SVX', 60.80, 56.74, 2], ['OVB', 82.65, 55.01, 2],
    ['IKT', 104.39, 52.27, 3], ['YKS', 129.77, 62.09, 2], ['VVO', 132.15, 43.40, 2],
    ['KHV', 135.19, 48.53, 3], ['PKC', 158.45, 53.17, 3], ['MSQ', 28.03, 53.88, 3],
    ['KBP', 30.89, 50.34, 2], ['ODS', 30.68, 46.43, 3], ['TBS', 44.95, 41.67, 3],
    ['EVN', 44.40, 40.15, 3], ['GYD', 50.05, 40.47, 2],
    // --- Middle East / Africa ---
    ['DXB', 55.36, 25.25, 1], ['AUH', 54.65, 24.43, 2], ['DOH', 51.61, 25.27, 1],
    ['RUH', 46.70, 24.96, 2], ['JED', 39.16, 21.68, 2], ['KWI', 47.97, 29.23, 3],
    ['BAH', 50.63, 26.27, 3], ['MCT', 58.28, 23.59, 2], ['TLV', 34.89, 32.01, 2],
    ['AMM', 35.99, 31.72, 3], ['BEY', 35.49, 33.82, 3], ['BGW', 44.23, 33.26, 3],
    ['IKA', 51.15, 35.42, 2], ['CAI', 31.41, 30.12, 1], ['ALG', 3.21, 36.69, 2],
    ['TUN', 10.23, 36.85, 3], ['CMN', -7.59, 33.37, 2], ['RAK', -8.04, 31.61, 3],
    ['LOS', 3.32, 6.58, 2], ['ABV', 7.26, 9.01, 3], ['ACC', -0.17, 5.61, 2],
    ['ABJ', -3.93, 5.26, 2], ['DSS', -17.07, 14.67, 2], ['BKO', -7.95, 12.53, 3],
    ['NDJ', 15.03, 12.13, 3], ['KAN', 8.52, 12.05, 3], ['DLA', 9.72, 4.01, 3],
    ['FIH', 15.44, -4.39, 2], ['LAD', 13.23, -8.86, 2], ['LUN', 28.45, -15.33, 3],
    ['HRE', 31.10, -17.93, 3], ['JNB', 28.25, -26.13, 1], ['CPT', 18.60, -33.97, 2],
    ['DUR', 31.12, -29.61, 3], ['WDH', 17.47, -22.48, 3], ['GBE', 25.92, -24.56, 3],
    ['MPM', 32.57, -25.92, 3], ['TNR', 47.48, -18.80, 2], ['MRU', 57.68, -20.43, 2],
    ['SEZ', 55.52, -4.67, 3], ['NBO', 36.93, -1.32, 1], ['ADD', 38.80, 8.98, 1],
    ['EBB', 32.44, 0.04, 3], ['KGL', 30.14, -1.97, 3], ['DAR', 39.20, -6.88, 3],
    ['JRO', 37.07, -3.43, 3], ['MGQ', 45.30, 2.01, 3], ['KRT', 32.55, 15.59, 3],
    ['ASM', 38.91, 15.29, 3], ['JIB', 43.16, 11.55, 3], ['TOM', -3.01, 16.73, 3],
    // --- South / Central Asia ---
    ['DEL', 77.10, 28.56, 1], ['BOM', 72.87, 19.09, 1], ['BLR', 77.71, 13.20, 2],
    ['MAA', 80.17, 12.99, 2], ['HYD', 78.43, 17.23, 2], ['CCU', 88.45, 22.65, 2],
    ['AMD', 72.63, 23.07, 3], ['GOI', 73.83, 15.38, 3], ['COK', 76.40, 10.15, 3],
    ['KHI', 67.16, 24.91, 2], ['LHE', 74.40, 31.52, 3], ['ISB', 72.83, 33.55, 3],
    ['KBL', 69.21, 34.57, 3], ['DAC', 90.40, 23.84, 2], ['CMB', 79.88, 7.18, 2],
    ['KTM', 85.36, 27.70, 2], ['TAS', 69.28, 41.26, 2], ['ALA', 77.04, 43.35, 2],
    ['NQZ', 71.47, 51.02, 3], ['FRU', 74.48, 43.06, 3], ['ULN', 106.77, 47.84, 3],
    // --- East / SE Asia ---
    ['SIN', 103.99, 1.36, 1], ['KUL', 101.71, 2.75, 1], ['CGK', 106.66, -6.13, 1],
    ['DPS', 115.17, -8.75, 2], ['SUB', 112.79, -7.38, 3], ['BKK', 100.75, 13.69, 1],
    ['DMK', 100.61, 13.91, 2], ['HKT', 98.32, 8.11, 3], ['CNX', 98.96, 18.77, 3],
    ['SGN', 106.65, 10.82, 2], ['HAN', 105.81, 21.22, 2], ['DAD', 108.20, 16.04, 3],
    ['PNH', 104.84, 11.55, 3], ['RGN', 96.13, 16.91, 2], ['VTE', 102.56, 17.99, 3],
    ['MNL', 121.02, 14.51, 1], ['CEB', 123.98, 10.31, 2], ['DVO', 125.65, 7.13, 3],
    ['BWN', 114.93, 4.94, 3], ['HKG', 113.91, 22.31, 1], ['TPE', 121.23, 25.08, 1],
    ['KHH', 120.35, 22.58, 3], ['PEK', 116.60, 40.07, 1], ['PKX', 116.41, 39.51, 2],
    ['PVG', 121.81, 31.14, 1], ['SHA', 121.34, 31.20, 2], ['CAN', 113.30, 23.39, 1],
    ['SZX', 113.81, 22.64, 2], ['CTU', 103.95, 30.58, 1], ['CKG', 106.64, 29.72, 2],
    ['XIY', 108.75, 34.45, 2], ['WUH', 114.21, 30.78, 2], ['KMG', 102.93, 24.99, 2],
    ['URC', 87.47, 43.91, 2], ['HRB', 126.25, 45.62, 3], ['SHE', 123.49, 41.64, 3],
    ['DLC', 121.54, 38.97, 3], ['TSN', 117.35, 39.12, 3], ['NKG', 118.86, 31.74, 3],
    ['HGH', 120.43, 30.23, 2], ['XMN', 118.13, 24.54, 3], ['CSX', 113.22, 28.19, 3],
    ['ICN', 126.45, 37.46, 1], ['GMP', 126.79, 37.56, 3], ['PUS', 128.94, 35.18, 2],
    ['CJU', 126.49, 33.51, 3], ['NRT', 140.39, 35.76, 1], ['HND', 139.78, 35.55, 1],
    ['KIX', 135.24, 34.43, 1], ['ITM', 135.44, 34.79, 3], ['NGO', 136.81, 34.86, 2],
    ['FUK', 130.45, 33.59, 2], ['CTS', 141.69, 42.78, 2], ['SDJ', 140.92, 38.14, 3],
    ['HIJ', 132.92, 34.44, 3], ['OKA', 127.65, 26.20, 2],
    // --- Oceania ---
    ['SYD', 151.18, -33.95, 1], ['MEL', 144.84, -37.67, 1], ['BNE', 153.12, -27.38, 2],
    ['PER', 115.97, -31.94, 2], ['ADL', 138.53, -34.95, 2], ['CBR', 149.19, -35.31, 3],
    ['CNS', 145.76, -16.89, 3], ['DRW', 130.88, -12.41, 2], ['ASP', 133.90, -23.81, 3],
    ['HBA', 147.51, -42.84, 3], ['AKL', 174.78, -37.01, 1], ['WLG', 174.81, -41.33, 3],
    ['CHC', 172.53, -43.49, 2], ['ZQN', 168.74, -45.02, 3], ['NAN', 177.44, -17.76, 3],
    ['PPT', -149.61, -17.56, 3], ['NOU', 166.21, -22.01, 3], ['POM', 147.22, -9.44, 3],
  ];

  /* Curated real average block times in minutes (midpoint of the two
   * directions, gate-to-gate) for benchmark long-haul routes. Pairs not
   * listed use the calibrated model: 40 min + great-circle km / 13. */
  const FLIGHT_OVERRIDES = {
    'JFK-LHR': 460,  // 7h10 E / 8h05 W
    'LHR-LAX': 660,  // ~10h35 W / 10h25 E avg
    'LHR-SIN': 790,  // ~13h10
    'LHR-DXB': 415,  // ~6h55
    'LHR-HKG': 750,  // ~12h30
    'LHR-PER': 1015, // QF9/10 ~16h55
    'LHR-JNB': 665,  // ~11h05
    'JFK-LAX': 350,  // 5h25 W / 6h15 E? avg ~5h50; use 350
    'JFK-SFO': 375,
    'JFK-GRU': 580,  // ~9h40
    'JFK-NRT': 830,  // ~13h50
    'JFK-HND': 830,
    'LAX-SYD': 880,  // ~14h40
    'LAX-NRT': 690,  // ~11h30
    'LAX-HND': 700,
    'SFO-HKG': 800,  // ~13h20
    'SYD-SIN': 480,  // ~8h
    'SYD-DXB': 845,  // ~14h05
    'SYD-AKL': 190,  // ~3h10
    'SIN-NRT': 425,  // ~7h05
    'SIN-CDG': 800,
    'DXB-JFK': 830,  // ~13h50
    'DXB-SIN': 445,
    'CDG-JFK': 480,  // ~8h
    'FRA-PEK': 580,
    'FRA-GRU': 705,
    'IST-JFK': 630,
    'DOH-AKL': 1050, // ~17h30 one of world's longest
    'SCL-SYD': 800,
    'GRU-LIS': 590,
    'JNB-SYD': 730,
    'HNL-LAX': 330,
    'AKL-PPT': 300,
    'SCL-IPC': 320,  // Santiago–Easter Is. ~5h20
  };

  /* Rail stations: id, lon, lat (city-centre terminals). */
  const RAIL_STATIONS = [
    ['LON', -0.126, 51.531], ['PAR', 2.355, 48.880], ['BRX', 4.336, 50.836],
    ['AMS', 4.900, 52.379], ['CGN', 6.959, 50.943], ['FRA', 8.663, 50.107],
    ['STR', 7.735, 48.585], ['BER', 13.369, 52.525], ['HAM', 10.007, 53.553],
    ['MUC', 11.561, 48.140], ['ZRH', 8.540, 47.378], ['MIL', 9.204, 45.486],
    ['ROM', 12.501, 41.901], ['NAP', 14.272, 40.852], ['VEN', 12.321, 45.441],
    ['LYO', 4.859, 45.760], ['MRS', 5.380, 43.303], ['BOR', -0.556, 44.826],
    ['MAD', -3.692, 40.407], ['BCN', 2.140, 41.379], ['SEV', -5.975, 37.391],
    ['VAL', -0.377, 39.467], ['MNC', -2.231, 53.477], ['BHM', -1.899, 52.478],
    ['EDB', -3.188, 55.952], ['GLW', -4.258, 55.859], ['CPH', 12.565, 55.673],
    ['STO', 18.058, 59.330], ['VIE', 16.376, 48.185], ['PRG', 14.435, 50.083],
    ['BUD', 19.085, 47.500], ['WAR', 21.003, 52.229], ['MOW', 37.655, 55.776],
    ['SPB', 30.362, 59.930], ['IST', 28.977, 41.014], ['ANK', 32.844, 39.937],
    ['TGR', -5.806, 35.772], ['CAS', -7.620, 33.597],
    ['NYP', -73.994, 40.750], ['PHI', -75.182, 39.956], ['WDC', -77.006, 38.897],
    ['BOS', -71.055, 42.352],
    ['TYO', 139.767, 35.681], ['OSA', 135.500, 34.733], ['HIR', 132.475, 34.398],
    ['HKT', 130.421, 33.590], ['SEN', 140.882, 38.260], ['AOM', 140.693, 40.827],
    ['HKD', 140.649, 41.905], ['SPK', 141.351, 43.069],
    ['PEK', 116.427, 39.865], ['SHG', 121.475, 31.250], ['NKG', 118.797, 32.060],
    ['XAN', 108.890, 34.246], ['WUH', 114.425, 30.610], ['GZH', 113.269, 23.000],
    ['SZN', 114.030, 22.610], ['HKW', 114.166, 22.305], ['CDU', 104.073, 30.696],
    ['CQG', 106.530, 29.610],
    ['SEL', 126.971, 37.555], ['PSN', 129.042, 35.115],
    ['TPI', 121.517, 25.048], ['KAO', 120.307, 22.687],
  ];

  /* Rail edges: [a, b, scheduled minutes] — fastest regular service. */
  const RAIL_EDGES = [
    // Eurostar / TGV / ICE / AVE / Frecciarossa / Sapsan / YHT / Al Boraq
    ['LON', 'PAR', 136], ['LON', 'BRX', 122], ['BRX', 'PAR', 82],
    ['BRX', 'AMS', 106], ['BRX', 'CGN', 107], ['CGN', 'FRA', 64],
    ['AMS', 'FRA', 235], ['FRA', 'BER', 235], ['BER', 'HAM', 105],
    ['HAM', 'CPH', 285], ['CPH', 'STO', 310], ['FRA', 'MUC', 190],
    ['BER', 'MUC', 230], ['MUC', 'ZRH', 210], ['MUC', 'VIE', 240],
    ['VIE', 'BUD', 160], ['VIE', 'PRG', 240], ['BER', 'PRG', 255],
    ['BER', 'WAR', 330], ['FRA', 'PAR', 228], ['PAR', 'STR', 106],
    ['STR', 'FRA', 100], ['PAR', 'LYO', 117], ['LYO', 'MRS', 100],
    ['PAR', 'MRS', 185], ['PAR', 'BOR', 124], ['PAR', 'BCN', 387],
    ['BCN', 'MAD', 150], ['MAD', 'SEV', 140], ['MAD', 'VAL', 105],
    ['PAR', 'ZRH', 244], ['ZRH', 'MIL', 197], ['MIL', 'ROM', 175],
    ['ROM', 'NAP', 70], ['MIL', 'VEN', 145],
    ['LON', 'MNC', 127], ['LON', 'BHM', 82], ['LON', 'EDB', 260],
    ['LON', 'GLW', 270], ['MNC', 'EDB', 190],
    ['MOW', 'SPB', 215], ['IST', 'ANK', 270], ['TGR', 'CAS', 130],
    // Amtrak NEC (NextGen Acela)
    ['NYP', 'WDC', 155], ['NYP', 'PHI', 72], ['PHI', 'WDC', 95], ['NYP', 'BOS', 220],
    // Shinkansen
    ['TYO', 'OSA', 141], ['OSA', 'HIR', 85], ['HIR', 'HKT', 65],
    ['TYO', 'SEN', 92], ['SEN', 'AOM', 95], ['AOM', 'HKD', 60], ['HKD', 'SPK', 210],
    // China Railway HSR / XRL
    ['PEK', 'SHG', 258], ['PEK', 'NKG', 195], ['NKG', 'SHG', 60],
    ['PEK', 'XAN', 270], ['PEK', 'WUH', 230], ['WUH', 'GZH', 220],
    ['SHG', 'WUH', 230], ['GZH', 'SZN', 30], ['SZN', 'HKW', 20],
    ['GZH', 'HKW', 47], ['CDU', 'CQG', 65], ['XAN', 'CDU', 180],
    // KTX / THSR
    ['SEL', 'PSN', 155], ['TPI', 'KAO', 95],
  ];

  /* Origin cities. airports: [iata, door-to-terminal minutes by the usual
   * mode (express rail / metro / taxi)]. station: rail station id. */
  const CITIES = [
    { id: 'london',  name: 'London',       lon: -0.12,  lat: 51.51, tz: 'Europe/London',
      airports: [['LHR', 45], ['LGW', 60], ['STN', 65], ['LCY', 30]], station: 'LON' },
    { id: 'paris',   name: 'Paris',        lon: 2.35,   lat: 48.86, tz: 'Europe/Paris',
      airports: [['CDG', 45], ['ORY', 40]], station: 'PAR' },
    { id: 'berlin',  name: 'Berlin',       lon: 13.40,  lat: 52.52, tz: 'Europe/Berlin',
      airports: [['BER', 35]], station: 'BER' },
    { id: 'amsterdam', name: 'Amsterdam',  lon: 4.90,   lat: 52.37, tz: 'Europe/Amsterdam',
      airports: [['AMS', 20]], station: 'AMS' },
    { id: 'madrid',  name: 'Madrid',       lon: -3.70,  lat: 40.42, tz: 'Europe/Madrid',
      airports: [['MAD', 25]], station: 'MAD' },
    { id: 'rome',    name: 'Rome',         lon: 12.50,  lat: 41.90, tz: 'Europe/Rome',
      airports: [['FCO', 35]], station: 'ROM' },
    { id: 'istanbul', name: 'Istanbul',    lon: 28.98,  lat: 41.01, tz: 'Europe/Istanbul',
      airports: [['IST', 50], ['SAW', 50]], station: 'IST' },
    { id: 'moscow',  name: 'Moscow',       lon: 37.62,  lat: 55.76, tz: 'Europe/Moscow',
      airports: [['SVO', 45], ['DME', 50]], station: 'MOW' },
    { id: 'newyork', name: 'New York',     lon: -73.99, lat: 40.74, tz: 'America/New_York',
      airports: [['JFK', 55], ['EWR', 45], ['LGA', 30]], station: 'NYP' },
    { id: 'chicago', name: 'Chicago',      lon: -87.63, lat: 41.88, tz: 'America/Chicago',
      airports: [['ORD', 40], ['MDW', 30]], station: null },
    { id: 'losangeles', name: 'Los Angeles', lon: -118.24, lat: 34.05, tz: 'America/Los_Angeles',
      airports: [['LAX', 35]], station: null },
    { id: 'sanfrancisco', name: 'San Francisco', lon: -122.42, lat: 37.77, tz: 'America/Los_Angeles',
      airports: [['SFO', 30]], station: null },
    { id: 'toronto', name: 'Toronto',      lon: -79.38, lat: 43.65, tz: 'America/Toronto',
      airports: [['YYZ', 35]], station: null },
    { id: 'mexicocity', name: 'Mexico City', lon: -99.13, lat: 19.43, tz: 'America/Mexico_City',
      airports: [['MEX', 30]], station: null },
    { id: 'bogota',  name: 'Bogotá',       lon: -74.07, lat: 4.61,  tz: 'America/Bogota',
      airports: [['BOG', 30]], station: null },
    { id: 'saopaulo', name: 'São Paulo',   lon: -46.63, lat: -23.55, tz: 'America/Sao_Paulo',
      airports: [['GRU', 45], ['CGH', 25]], station: null },
    { id: 'buenosaires', name: 'Buenos Aires', lon: -58.38, lat: -34.61, tz: 'America/Argentina/Buenos_Aires',
      airports: [['EZE', 45], ['AEP', 15]], station: null },
    { id: 'cairo',   name: 'Cairo',        lon: 31.24,  lat: 30.05, tz: 'Africa/Cairo',
      airports: [['CAI', 30]], station: null },
    { id: 'lagos',   name: 'Lagos',        lon: 3.39,   lat: 6.45,  tz: 'Africa/Lagos',
      airports: [['LOS', 45]], station: null },
    { id: 'nairobi', name: 'Nairobi',      lon: 36.82,  lat: -1.29, tz: 'Africa/Nairobi',
      airports: [['NBO', 40]], station: null },
    { id: 'johannesburg', name: 'Johannesburg', lon: 28.05, lat: -26.20, tz: 'Africa/Johannesburg',
      airports: [['JNB', 25]], station: null },
    { id: 'dubai',   name: 'Dubai',        lon: 55.27,  lat: 25.20, tz: 'Asia/Dubai',
      airports: [['DXB', 20]], station: null },
    { id: 'mumbai',  name: 'Mumbai',       lon: 72.88,  lat: 19.08, tz: 'Asia/Kolkata',
      airports: [['BOM', 40]], station: null },
    { id: 'delhi',   name: 'Delhi',        lon: 77.21,  lat: 28.61, tz: 'Asia/Kolkata',
      airports: [['DEL', 40]], station: null },
    { id: 'singapore', name: 'Singapore',  lon: 103.85, lat: 1.29,  tz: 'Asia/Singapore',
      airports: [['SIN', 25]], station: null },
    { id: 'bangkok', name: 'Bangkok',      lon: 100.50, lat: 13.76, tz: 'Asia/Bangkok',
      airports: [['BKK', 35], ['DMK', 35]], station: null },
    { id: 'hongkong', name: 'Hong Kong',   lon: 114.17, lat: 22.30, tz: 'Asia/Hong_Kong',
      airports: [['HKG', 30]], station: 'HKW' },
    { id: 'shanghai', name: 'Shanghai',    lon: 121.47, lat: 31.23, tz: 'Asia/Shanghai',
      airports: [['PVG', 45], ['SHA', 25]], station: 'SHG' },
    { id: 'beijing', name: 'Beijing',      lon: 116.40, lat: 39.90, tz: 'Asia/Shanghai',
      airports: [['PEK', 35], ['PKX', 50]], station: 'PEK' },
    { id: 'seoul',   name: 'Seoul',        lon: 126.98, lat: 37.57, tz: 'Asia/Seoul',
      airports: [['ICN', 55], ['GMP', 25]], station: 'SEL' },
    { id: 'tokyo',   name: 'Tokyo',        lon: 139.76, lat: 35.68, tz: 'Asia/Tokyo',
      airports: [['HND', 30], ['NRT', 70]], station: 'TYO' },
    { id: 'sydney',  name: 'Sydney',       lon: 151.21, lat: -33.87, tz: 'Australia/Sydney',
      airports: [['SYD', 25]], station: null },
    { id: 'auckland', name: 'Auckland',    lon: 174.76, lat: -36.85, tz: 'Pacific/Auckland',
      airports: [['AKL', 35]], station: null },
  ];

  /* Reference places labelled on the map (time-to-reach is computed). */
  const PLACES = [
    ['Reykjavík', -21.9, 64.15], ['Honolulu', -157.86, 21.31], ['Anchorage', -149.9, 61.22],
    ['Vancouver', -123.12, 49.28], ['Seattle', -122.33, 47.61], ['Denver', -104.99, 39.74],
    ['Houston', -95.37, 29.76], ['Miami', -80.19, 25.76], ['Havana', -82.38, 23.13],
    ['Montréal', -73.57, 45.50], ['Lima', -77.04, -12.05], ['Santiago', -70.65, -33.45],
    ['Manaus', -60.02, -3.10], ['Rio de Janeiro', -43.20, -22.91], ['Montevideo', -56.16, -34.90],
    ['Ushuaia', -68.30, -54.80], ['Casablanca', -7.59, 33.57], ['Timbuktu', -3.0, 16.77],
    ['Accra', -0.19, 5.60], ['Kinshasa', 15.31, -4.32], ['Addis Ababa', 38.74, 9.03],
    ['Cape Town', 18.42, -33.92], ['Antananarivo', 47.51, -18.88], ['Khartoum', 32.53, 15.55],
    ['Tehran', 51.39, 35.69], ['Riyadh', 46.72, 24.63], ['Doha', 51.53, 25.29],
    ['Karachi', 67.01, 24.86], ['Dhaka', 90.41, 23.81], ['Kathmandu', 85.32, 27.71],
    ['Almaty', 76.89, 43.24], ['Tashkent', 69.24, 41.30], ['Novosibirsk', 82.92, 55.03],
    ['Irkutsk', 104.28, 52.29], ['Yakutsk', 129.73, 62.03], ['Vladivostok', 131.89, 43.12],
    ['Ulaanbaatar', 106.92, 47.89], ['Hanoi', 105.85, 21.03], ['Manila', 120.98, 14.60],
    ['Jakarta', 106.85, -6.21], ['Perth', 115.86, -31.95], ['Melbourne', 144.96, -37.81],
    ['Darwin', 130.84, -12.46], ['Alice Springs', 133.88, -23.70], ['Wellington', 174.78, -41.29],
    ['Suva', 178.44, -18.14], ['Papeete', -149.57, -17.54], ['Port Moresby', 147.18, -9.44],
    ['Easter Island', -109.35, -27.11], ['Punta Arenas', -70.91, -53.16],
    ['McMurdo Stn', 166.67, -77.85], ['Nuuk', -51.74, 64.18],
  ];

  const DATA = { AIRPORTS, FLIGHT_OVERRIDES, RAIL_STATIONS, RAIL_EDGES, CITIES, PLACES };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else global.DATA = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
