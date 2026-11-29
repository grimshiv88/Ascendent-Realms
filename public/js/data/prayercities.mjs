// Cities a player can pick for prayer times when they don't share their device's location:
// [country code, city, latitude, longitude]. Every Emirate, the big cities of the Gulf and the wider
// Muslim world, a few cities in each country that spans several time zones, and the capitals of the
// rest. (About 1 km is plenty: a degree of longitude moves prayer times by 4 minutes.)
export const PRAYER_CITIES = [
  // United Arab Emirates
  ['ae', 'Abu Dhabi', 24.45, 54.38], ['ae', 'Dubai', 25.2, 55.27], ['ae', 'Sharjah', 25.35, 55.39], ['ae', 'Ajman', 25.41, 55.44],
  ['ae', 'Umm Al Quwain', 25.56, 55.55], ['ae', 'Ras Al Khaimah', 25.79, 55.94], ['ae', 'Fujairah', 25.12, 56.33], ['ae', 'Al Ain', 24.21, 55.74],
  ['ae', 'Khor Fakkan', 25.34, 56.35], ['ae', 'Kalba', 25.05, 56.35], ['ae', 'Madinat Zayed', 23.69, 53.71], ['ae', 'Ruwais', 24.11, 52.73],
  ['ae', 'Dibba', 25.62, 56.27], ['ae', 'Hatta', 24.8, 56.12],
  // Saudi Arabia
  ['sa', 'Makkah', 21.42, 39.83], ['sa', 'Madinah', 24.47, 39.61], ['sa', 'Riyadh', 24.71, 46.68], ['sa', 'Jeddah', 21.49, 39.19],
  ['sa', 'Dammam', 26.43, 50.1], ['sa', 'Taif', 21.27, 40.42], ['sa', 'Tabuk', 28.38, 36.57], ['sa', 'Abha', 18.22, 42.51],
  ['sa', 'Hail', 27.52, 41.69], ['sa', 'Buraidah', 26.33, 43.97], ['sa', 'Jazan', 16.89, 42.55], ['sa', 'Najran', 17.49, 44.13], ['sa', 'Al Hofuf', 25.38, 49.59],
  // The Gulf
  ['qa', 'Doha', 25.29, 51.53], ['kw', 'Kuwait City', 29.38, 47.99], ['bh', 'Manama', 26.23, 50.59],
  ['om', 'Muscat', 23.59, 58.41], ['om', 'Salalah', 17.02, 54.09], ['om', 'Sohar', 24.36, 56.75], ['om', 'Nizwa', 22.93, 57.53], ['om', 'Sur', 22.57, 59.53],
  ['ye', "Sana'a", 15.37, 44.19], ['ye', 'Aden', 12.79, 45.03], ['ye', 'Mukalla', 14.54, 49.13],
  // Middle East
  ['iq', 'Baghdad', 33.32, 44.37], ['iq', 'Basra', 30.51, 47.81], ['iq', 'Erbil', 36.19, 44.01], ['iq', 'Mosul', 36.34, 43.13], ['iq', 'Najaf', 32.0, 44.34],
  ['jo', 'Amman', 31.95, 35.93], ['jo', 'Aqaba', 29.53, 35.01], ['lb', 'Beirut', 33.89, 35.5], ['lb', 'Tripoli', 34.44, 35.85],
  ['sy', 'Damascus', 33.51, 36.29], ['sy', 'Aleppo', 36.2, 37.13], ['ps', 'Al-Quds (Jerusalem)', 31.78, 35.23], ['ps', 'Gaza', 31.5, 34.47],
  ['ps', 'Nablus', 32.22, 35.26], ['ps', 'Hebron', 31.53, 35.1],
  ['ir', 'Tehran', 35.69, 51.39], ['ir', 'Mashhad', 36.3, 59.6], ['ir', 'Isfahan', 32.65, 51.67], ['ir', 'Shiraz', 29.59, 52.58], ['ir', 'Tabriz', 38.08, 46.29],
  ['tr', 'Istanbul', 41.01, 28.98], ['tr', 'Ankara', 39.93, 32.86], ['tr', 'Izmir', 38.42, 27.14], ['tr', 'Konya', 37.87, 32.48], ['tr', 'Antalya', 36.9, 30.7], ['tr', 'Erzurum', 39.9, 41.27], ['tr', 'Diyarbakir', 37.91, 40.24],
  ['cy', 'Nicosia', 35.19, 33.38],
  // North Africa
  ['eg', 'Cairo', 30.04, 31.24], ['eg', 'Alexandria', 31.2, 29.92], ['eg', 'Aswan', 24.09, 32.9], ['eg', 'Luxor', 25.69, 32.64], ['eg', 'Port Said', 31.26, 32.3],
  ['ly', 'Tripoli', 32.89, 13.19], ['ly', 'Benghazi', 32.12, 20.09], ['tn', 'Tunis', 36.81, 10.18], ['tn', 'Sfax', 34.74, 10.76],
  ['dz', 'Algiers', 36.75, 3.06], ['dz', 'Oran', 35.7, -0.63], ['dz', 'Constantine', 36.37, 6.61],
  ['ma', 'Rabat', 34.02, -6.84], ['ma', 'Casablanca', 33.57, -7.59], ['ma', 'Marrakesh', 31.63, -7.99], ['ma', 'Fes', 34.03, -5.0], ['ma', 'Tangier', 35.76, -5.83],
  ['eh', 'Laayoune', 27.15, -13.2], ['mr', 'Nouakchott', 18.08, -15.98], ['sd', 'Khartoum', 15.5, 32.56], ['sd', 'Port Sudan', 19.62, 37.22], ['ss', 'Juba', 4.85, 31.58],
  // Africa
  ['so', 'Mogadishu', 2.05, 45.32], ['so', 'Hargeisa', 9.56, 44.06], ['dj', 'Djibouti', 11.59, 43.15], ['er', 'Asmara', 15.32, 38.93], ['et', 'Addis Ababa', 9.03, 38.74],
  ['ke', 'Nairobi', -1.29, 36.82], ['ke', 'Mombasa', -4.04, 39.67], ['tz', 'Dar es Salaam', -6.79, 39.21], ['tz', 'Zanzibar', -6.17, 39.2], ['tz', 'Dodoma', -6.16, 35.75],
  ['ug', 'Kampala', 0.35, 32.58], ['rw', 'Kigali', -1.95, 30.06], ['bi', 'Gitega', -3.43, 29.93], ['km', 'Moroni', -11.7, 43.26], ['mg', 'Antananarivo', -18.88, 47.51],
  ['mu', 'Port Louis', -20.16, 57.5], ['sc', 'Victoria', -4.62, 55.45], ['yt', 'Mamoudzou', -12.78, 45.23], ['re', 'Saint-Denis', -20.88, 55.45],
  ['mz', 'Maputo', -25.97, 32.57], ['mw', 'Lilongwe', -13.96, 33.79], ['zm', 'Lusaka', -15.39, 28.32], ['zw', 'Harare', -17.83, 31.05],
  ['za', 'Johannesburg', -26.2, 28.05], ['za', 'Cape Town', -33.92, 18.42], ['za', 'Durban', -29.86, 31.03], ['bw', 'Gaborone', -24.65, 25.91], ['na', 'Windhoek', -22.56, 17.08],
  ['ls', 'Maseru', -29.31, 27.48], ['sz', 'Mbabane', -26.31, 31.14], ['ao', 'Luanda', -8.84, 13.23], ['cd', 'Kinshasa', -4.44, 15.27], ['cg', 'Brazzaville', -4.27, 15.28],
  ['ga', 'Libreville', 0.39, 9.45], ['gq', 'Malabo', 3.75, 8.78], ['st', 'Sao Tome', 0.34, 6.73], ['cm', 'Yaounde', 3.85, 11.5], ['cm', 'Douala', 4.05, 9.77],
  ['cf', 'Bangui', 4.39, 18.56], ['td', "N'Djamena", 12.13, 15.06], ['ne', 'Niamey', 13.51, 2.11], ['ng', 'Lagos', 6.52, 3.38], ['ng', 'Abuja', 9.08, 7.4],
  ['ng', 'Kano', 12.0, 8.52], ['ng', 'Sokoto', 13.06, 5.24], ['bj', 'Porto-Novo', 6.5, 2.6], ['tg', 'Lome', 6.13, 1.22], ['gh', 'Accra', 5.6, -0.19],
  ['bf', 'Ouagadougou', 12.37, -1.52], ['ml', 'Bamako', 12.64, -8.0], ['ml', 'Timbuktu', 16.77, -3.01], ['ci', 'Abidjan', 5.36, -4.01], ['lr', 'Monrovia', 6.3, -10.8],
  ['sl', 'Freetown', 8.47, -13.23], ['gn', 'Conakry', 9.64, -13.58], ['gw', 'Bissau', 11.86, -15.6], ['sn', 'Dakar', 14.72, -17.47], ['sn', 'Touba', 14.85, -15.88],
  ['gm', 'Banjul', 13.45, -16.58], ['cv', 'Praia', 14.93, -23.51],
  // South and Central Asia
  ['pk', 'Karachi', 24.86, 67.0], ['pk', 'Lahore', 31.55, 74.34], ['pk', 'Islamabad', 33.68, 73.05], ['pk', 'Peshawar', 34.01, 71.58], ['pk', 'Quetta', 30.18, 66.98], ['pk', 'Multan', 30.16, 71.52],
  ['af', 'Kabul', 34.56, 69.21], ['af', 'Herat', 34.35, 62.2], ['af', 'Kandahar', 31.61, 65.71],
  ['in', 'Delhi', 28.61, 77.21], ['in', 'Mumbai', 19.08, 72.88], ['in', 'Hyderabad', 17.39, 78.49], ['in', 'Kolkata', 22.57, 88.36], ['in', 'Chennai', 13.08, 80.27],
  ['in', 'Bengaluru', 12.97, 77.59], ['in', 'Lucknow', 26.85, 80.95], ['in', 'Srinagar', 34.08, 74.8], ['in', 'Kozhikode', 11.26, 75.78], ['in', 'Ahmedabad', 23.02, 72.57],
  ['bd', 'Dhaka', 23.81, 90.41], ['bd', 'Chittagong', 22.36, 91.78], ['bd', 'Sylhet', 24.89, 91.87], ['lk', 'Colombo', 6.93, 79.86], ['mv', 'Male', 4.18, 73.51],
  ['np', 'Kathmandu', 27.72, 85.32], ['bt', 'Thimphu', 27.47, 89.64],
  ['kz', 'Astana', 51.17, 71.45], ['kz', 'Almaty', 43.24, 76.89], ['kz', 'Aktobe', 50.28, 57.17], ['uz', 'Tashkent', 41.3, 69.24], ['uz', 'Samarkand', 39.65, 66.96], ['uz', 'Bukhara', 39.77, 64.42],
  ['tm', 'Ashgabat', 37.96, 58.33], ['tj', 'Dushanbe', 38.56, 68.77], ['kg', 'Bishkek', 42.87, 74.59], ['az', 'Baku', 40.41, 49.87], ['ge', 'Tbilisi', 41.72, 44.79], ['am', 'Yerevan', 40.18, 44.51],
  ['mn', 'Ulaanbaatar', 47.89, 106.91],
  // East and South East Asia
  ['id', 'Jakarta', -6.21, 106.85], ['id', 'Surabaya', -7.25, 112.75], ['id', 'Bandung', -6.92, 107.61], ['id', 'Medan', 3.6, 98.67], ['id', 'Banda Aceh', 5.55, 95.32],
  ['id', 'Makassar', -5.15, 119.43], ['id', 'Balikpapan', -1.27, 116.83], ['id', 'Denpasar', -8.65, 115.22], ['id', 'Jayapura', -2.53, 140.72], ['id', 'Ambon', -3.69, 128.18],
  ['my', 'Kuala Lumpur', 3.14, 101.69], ['my', 'Penang', 5.41, 100.33], ['my', 'Johor Bahru', 1.49, 103.74], ['my', 'Kota Kinabalu', 5.98, 116.07], ['my', 'Kuching', 1.55, 110.36], ['my', 'Kota Bharu', 6.13, 102.24],
  ['sg', 'Singapore', 1.35, 103.82], ['bn', 'Bandar Seri Begawan', 4.9, 114.94], ['th', 'Bangkok', 13.76, 100.5], ['th', 'Pattani', 6.87, 101.25],
  ['ph', 'Manila', 14.6, 120.98], ['ph', 'Cotabato', 7.22, 124.25], ['ph', 'Zamboanga', 6.91, 122.08], ['mm', 'Yangon', 16.87, 96.2], ['kh', 'Phnom Penh', 11.56, 104.92],
  ['la', 'Vientiane', 17.98, 102.63], ['vn', 'Hanoi', 21.03, 105.85], ['vn', 'Ho Chi Minh City', 10.82, 106.63], ['tl', 'Dili', -8.56, 125.57],
  ['cn', 'Beijing', 39.9, 116.41], ['cn', 'Shanghai', 31.23, 121.47], ['cn', 'Guangzhou', 23.13, 113.26], ['cn', 'Urumqi', 43.83, 87.62], ['cn', 'Kashgar', 39.47, 75.99],
  ['cn', 'Lanzhou', 36.06, 103.83], ['cn', 'Xining', 36.62, 101.78], ['cn', 'Yinchuan', 38.49, 106.23], ['hk', 'Hong Kong', 22.32, 114.17], ['mo', 'Macau', 22.2, 113.54],
  ['tw', 'Taipei', 25.03, 121.57], ['jp', 'Tokyo', 35.68, 139.69], ['jp', 'Osaka', 34.69, 135.5], ['jp', 'Sapporo', 43.06, 141.35], ['kr', 'Seoul', 37.57, 126.98], ['kr', 'Busan', 35.18, 129.08], ['kp', 'Pyongyang', 39.04, 125.76],
  // Europe
  ['gb', 'London', 51.51, -0.13], ['gb', 'Birmingham', 52.49, -1.89], ['gb', 'Manchester', 53.48, -2.24], ['gb', 'Bradford', 53.8, -1.75], ['gb', 'Leicester', 52.64, -1.13],
  ['gb', 'Glasgow', 55.86, -4.25], ['gb', 'Edinburgh', 55.95, -3.19], ['gb', 'Cardiff', 51.48, -3.18], ['gb', 'Belfast', 54.6, -5.93], ['ie', 'Dublin', 53.35, -6.26],
  ['fr', 'Paris', 48.86, 2.35], ['fr', 'Marseille', 43.3, 5.37], ['fr', 'Lyon', 45.76, 4.84], ['fr', 'Toulouse', 43.6, 1.44], ['fr', 'Lille', 50.63, 3.06], ['fr', 'Strasbourg', 48.57, 7.75],
  ['de', 'Berlin', 52.52, 13.4], ['de', 'Hamburg', 53.55, 9.99], ['de', 'Munich', 48.14, 11.58], ['de', 'Cologne', 50.94, 6.96], ['de', 'Frankfurt', 50.11, 8.68],
  ['nl', 'Amsterdam', 52.37, 4.9], ['nl', 'Rotterdam', 51.92, 4.48], ['be', 'Brussels', 50.85, 4.35], ['be', 'Antwerp', 51.22, 4.4], ['lu', 'Luxembourg', 49.61, 6.13],
  ['ch', 'Zurich', 47.38, 8.54], ['ch', 'Geneva', 46.2, 6.14], ['at', 'Vienna', 48.21, 16.37], ['it', 'Rome', 41.9, 12.5], ['it', 'Milan', 45.46, 9.19], ['it', 'Palermo', 38.12, 13.36],
  ['es', 'Madrid', 40.42, -3.7], ['es', 'Barcelona', 41.39, 2.17], ['es', 'Granada', 37.18, -3.6], ['es', 'Cordoba', 37.89, -4.78], ['es', 'Ceuta', 35.89, -5.32], ['es', 'Las Palmas', 28.12, -15.43],
  ['pt', 'Lisbon', 38.72, -9.14], ['pt', 'Porto', 41.15, -8.61], ['gi', 'Gibraltar', 36.14, -5.35], ['mt', 'Valletta', 35.9, 14.51], ['mc', 'Monaco', 43.74, 7.42], ['ad', 'Andorra la Vella', 42.51, 1.52],
  ['sm', 'San Marino', 43.94, 12.45], ['va', 'Vatican City', 41.9, 12.45], ['li', 'Vaduz', 47.14, 9.52],
  ['dk', 'Copenhagen', 55.68, 12.57], ['se', 'Stockholm', 59.33, 18.07], ['se', 'Malmo', 55.6, 13.0], ['se', 'Gothenburg', 57.71, 11.97], ['no', 'Oslo', 59.91, 10.75], ['no', 'Bergen', 60.39, 5.32], ['no', 'Tromso', 69.65, 18.96],
  ['fi', 'Helsinki', 60.17, 24.94], ['is', 'Reykjavik', 64.15, -21.94], ['fo', 'Torshavn', 62.01, -6.77], ['ee', 'Tallinn', 59.44, 24.75], ['lv', 'Riga', 56.95, 24.11], ['lt', 'Vilnius', 54.69, 25.28],
  ['pl', 'Warsaw', 52.23, 21.01], ['cz', 'Prague', 50.08, 14.44], ['sk', 'Bratislava', 48.15, 17.11], ['hu', 'Budapest', 47.5, 19.04], ['si', 'Ljubljana', 46.06, 14.51],
  ['hr', 'Zagreb', 45.81, 15.98], ['ba', 'Sarajevo', 43.86, 18.41], ['ba', 'Mostar', 43.34, 17.81], ['rs', 'Belgrade', 44.79, 20.45], ['rs', 'Novi Pazar', 43.14, 20.51], ['me', 'Podgorica', 42.44, 19.26],
  ['al', 'Tirana', 41.33, 19.82], ['mk', 'Skopje', 42.0, 21.43], ['gr', 'Athens', 37.98, 23.73], ['gr', 'Komotini', 41.12, 25.4], ['bg', 'Sofia', 42.7, 23.32], ['ro', 'Bucharest', 44.43, 26.1],
  ['md', 'Chisinau', 47.01, 28.86], ['ua', 'Kyiv', 50.45, 30.52], ['ua', 'Simferopol', 44.95, 34.1], ['by', 'Minsk', 53.9, 27.56],
  ['ru', 'Moscow', 55.76, 37.62], ['ru', 'Saint Petersburg', 59.93, 30.34], ['ru', 'Kazan', 55.79, 49.12], ['ru', 'Ufa', 54.74, 55.97], ['ru', 'Grozny', 43.32, 45.69],
  ['ru', 'Makhachkala', 42.98, 47.5], ['ru', 'Yekaterinburg', 56.84, 60.6], ['ru', 'Novosibirsk', 55.03, 82.92], ['ru', 'Irkutsk', 52.29, 104.28], ['ru', 'Vladivostok', 43.12, 131.89],
  // The Americas
  ['us', 'New York', 40.71, -74.01], ['us', 'Washington DC', 38.91, -77.04], ['us', 'Detroit (Dearborn)', 42.32, -83.18], ['us', 'Chicago', 41.88, -87.63], ['us', 'Houston', 29.76, -95.37],
  ['us', 'Dallas', 32.78, -96.8], ['us', 'Atlanta', 33.75, -84.39], ['us', 'Miami', 25.76, -80.19], ['us', 'Minneapolis', 44.98, -93.27], ['us', 'Denver', 39.74, -104.99],
  ['us', 'Phoenix', 33.45, -112.07], ['us', 'Los Angeles', 34.05, -118.24], ['us', 'San Francisco', 37.77, -122.42], ['us', 'Seattle', 47.61, -122.33], ['us', 'Anchorage', 61.22, -149.9], ['us', 'Honolulu', 21.31, -157.86],
  ['ca', 'Toronto', 43.65, -79.38], ['ca', 'Montreal', 45.5, -73.57], ['ca', 'Ottawa', 45.42, -75.7], ['ca', 'Halifax', 44.65, -63.58], ['ca', 'Winnipeg', 49.9, -97.14],
  ['ca', 'Calgary', 51.05, -114.07], ['ca', 'Edmonton', 53.55, -113.49], ['ca', 'Vancouver', 49.28, -123.12], ['ca', "St. John's", 47.56, -52.71],
  ['mx', 'Mexico City', 19.43, -99.13], ['mx', 'Monterrey', 25.69, -100.32], ['mx', 'Tijuana', 32.51, -117.04], ['mx', 'Cancun', 21.16, -86.85], ['gt', 'Guatemala City', 14.63, -90.51],
  ['bz', 'Belmopan', 17.25, -88.77], ['sv', 'San Salvador', 13.69, -89.22], ['hn', 'Tegucigalpa', 14.07, -87.19], ['ni', 'Managua', 12.11, -86.24], ['cr', 'San Jose', 9.93, -84.08], ['pa', 'Panama City', 8.98, -79.52],
  ['cu', 'Havana', 23.11, -82.37], ['jm', 'Kingston', 18.0, -76.79], ['ht', 'Port-au-Prince', 18.59, -72.31], ['do', 'Santo Domingo', 18.49, -69.93], ['pr', 'San Juan', 18.47, -66.11],
  ['bs', 'Nassau', 25.05, -77.35], ['bb', 'Bridgetown', 13.1, -59.61], ['tt', 'Port of Spain', 10.66, -61.51], ['gd', "St. George's", 12.06, -61.75], ['lc', 'Castries', 14.01, -60.99],
  ['vc', 'Kingstown', 13.16, -61.22], ['ag', "St. John's", 17.12, -61.85], ['dm', 'Roseau', 15.3, -61.39], ['kn', 'Basseterre', 17.3, -62.72], ['aw', 'Oranjestad', 12.52, -70.03], ['cw', 'Willemstad', 12.12, -68.93],
  ['gy', 'Georgetown', 6.8, -58.16], ['sr', 'Paramaribo', 5.85, -55.2], ['gf', 'Cayenne', 4.92, -52.33], ['ve', 'Caracas', 10.48, -66.9], ['co', 'Bogota', 4.71, -74.07], ['ec', 'Quito', -0.18, -78.47],
  ['pe', 'Lima', -12.05, -77.04], ['bo', 'La Paz', -16.5, -68.15], ['cl', 'Santiago', -33.45, -70.67], ['ar', 'Buenos Aires', -34.6, -58.38], ['ar', 'Cordoba', -31.42, -64.18], ['uy', 'Montevideo', -34.9, -56.16],
  ['py', 'Asuncion', -25.26, -57.58], ['br', 'Sao Paulo', -23.55, -46.63], ['br', 'Rio de Janeiro', -22.91, -43.17], ['br', 'Brasilia', -15.79, -47.88], ['br', 'Foz do Iguacu', -25.55, -54.59],
  ['br', 'Recife', -8.05, -34.88], ['br', 'Manaus', -3.12, -60.02],
  // Oceania
  ['au', 'Sydney', -33.87, 151.21], ['au', 'Melbourne', -37.81, 144.96], ['au', 'Brisbane', -27.47, 153.03], ['au', 'Adelaide', -34.93, 138.6], ['au', 'Perth', -31.95, 115.86],
  ['au', 'Darwin', -12.46, 130.84], ['au', 'Canberra', -35.28, 149.13], ['nz', 'Auckland', -36.85, 174.76], ['nz', 'Wellington', -41.29, 174.78], ['nz', 'Christchurch', -43.53, 172.64],
  ['fj', 'Suva', -18.14, 178.44], ['pg', 'Port Moresby', -9.44, 147.18], ['nc', 'Noumea', -22.28, 166.46], ['sb', 'Honiara', -9.43, 159.95], ['vu', 'Port Vila', -17.73, 168.32],
  ['ws', 'Apia', -13.83, -171.76], ['to', "Nuku'alofa", -21.14, -175.2], ['pf', 'Papeete', -17.54, -149.57], ['gu', 'Hagatna', 13.48, 144.75], ['ki', 'Tarawa', 1.45, 172.98],
];

// The listed city nearest to a spot (to tell the player what their shared location is close to)
export function nearestCity(lat, lon) {
  let best = null, bestD = Infinity;
  for (const c of PRAYER_CITIES) {
    const dLat = c[2] - lat, dLon = (c[3] - lon) * Math.cos((lat * Math.PI) / 180);
    const d = dLat * dLat + dLon * dLon;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}
