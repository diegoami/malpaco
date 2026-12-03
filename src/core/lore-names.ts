// T179: lore names for Continents and Pangea maps (#484, owner decisions #480).
//
// Continents maps: each landmass takes a real continent's name, each macroregion one of its
// countries, each province one of that country's historical regions. Pangea maps: one landmass,
// "Atlantis", with invented macroregion and region names (original to this project; not from
// any game or book). As with T94 (`flavour-names.ts`), names give a sense of place only:
// geometry, adjacency, bonuses and play never depend on them, and the draw has its own stream.
//
// Regions are historical regions, not modern state borders, where the two differ. Every
// country lists at least ten, the largest macroregion's size. Each country records where its
// regions come from (`source`). No name is shared by two entries of these pools.

import {DeterministicRng} from "./rng";
import type {GameMap} from "./types";

export interface LoreCountry {readonly name: string; readonly source: string; readonly regions: readonly string[]}
export interface LoreContinent {readonly name: string; readonly countries: readonly LoreCountry[]}
export interface LoreRealm {readonly name: string; readonly regions: readonly string[]}
export interface LoreAtlantis {readonly name: string; readonly realms: readonly LoreRealm[]}
export type LorePool = "continents" | "atlantis";

const W = "Wikipedia";
export const CONTINENTS: readonly LoreContinent[] = [
  {name: "Europe", countries: [
    {name: "Germany", source: `${W}: historical states and regions of Germany`, regions: ["Bayern", "Preussen", "Sachsen", "Westfalen", "Schwaben", "Franken", "Hessen", "Thüringen", "Baden", "Württemberg", "Holstein", "Mecklenburg", "Brandenburg", "Pfalz"]},
    {name: "Italy", source: `${W}: historical regions of Italy`, regions: ["Toscana", "Lombardia", "Puglia", "Piemonte", "Liguria", "Veneto", "Emilia", "Romagna", "Umbria", "Marche", "Lazio", "Abruzzo", "Campania", "Calabria", "Friuli"]},
    {name: "France", source: `${W}: provinces of France (Ancien Régime)`, regions: ["Bretagne", "Normandie", "Provence", "Bourgogne", "Aquitaine", "Gascogne", "Languedoc", "Picardie", "Champagne", "Lorraine", "Alsace", "Auvergne", "Limousin", "Poitou", "Anjou", "Dauphiné"]},
    {name: "Spain", source: `${W}: historical regions of Spain`, regions: ["Castilla", "León", "Aragón", "Navarra", "Cataluña", "Valencia", "Andalucía", "Galicia", "Asturias", "Extremadura", "Murcia", "Cantabria", "La Rioja"]},
    {name: "Portugal", source: `${W}: provinces of Portugal (1936)`, regions: ["Minho", "Trás-os-Montes", "Douro Litoral", "Beira Alta", "Beira Baixa", "Beira Litoral", "Estremadura", "Ribatejo", "Alto Alentejo", "Baixo Alentejo", "Algarve"]},
    {name: "Great Britain", source: `${W}: Heptarchy and historical kingdoms of Britain`, regions: ["Wessex", "Mercia", "Northumbria", "East Anglia", "Kent", "Sussex", "Essex", "Cornwall", "Cumbria", "Strathclyde", "Gwynedd", "Powys", "Lothian", "Fife", "Galloway"]},
    {name: "Poland", source: `${W}: historical regions of Poland`, regions: ["Mazowsze", "Małopolska", "Wielkopolska", "Śląsk", "Pomorze", "Kujawy", "Podlasie", "Warmia", "Mazury", "Kaszuby", "Ziemia Lubuska", "Podhale"]},
    {name: "Netherlands", source: `${W}: historical regions of the Netherlands`, regions: ["Holland", "Zeeland", "Friesland", "Groningen", "Drenthe", "Overijssel", "Gelderland", "Utrecht", "Brabant", "Limburg", "Twente", "Veluwe"]},
    {name: "Greece", source: `${W}: regions of ancient Greece`, regions: ["Attica", "Boeotia", "Thessaly", "Epirus", "Thrace", "Achaea", "Arcadia", "Laconia", "Messenia", "Argolis", "Elis", "Aetolia", "Phocis"]},
    {name: "Sweden", source: `${W}: provinces of Sweden (landskap)`, regions: ["Skåne", "Småland", "Uppland", "Västergötland", "Östergötland", "Värmland", "Dalarna", "Jämtland", "Norrbotten", "Lappland", "Halland", "Blekinge", "Södermanland", "Hälsingland"]},
    {name: "Norway", source: `${W}: traditional districts of Norway`, regions: ["Viken", "Agder", "Rogaland", "Hordaland", "Sogn", "Møre", "Trøndelag", "Hålogaland", "Finnmark", "Telemark", "Hedmark", "Gudbrandsdal"]},
  ]},
  {name: "Asia", countries: [
    {name: "China", source: `${W}: provinces of China (historical)`, regions: ["Shandong", "Sichuan", "Hunan", "Hubei", "Henan", "Hebei", "Shanxi", "Shaanxi", "Jiangsu", "Zhejiang", "Fujian", "Guangdong", "Yunnan", "Gansu"]},
    {name: "Japan", source: `${W}: provinces of Japan`, regions: ["Musashi", "Sagami", "Owari", "Mino", "Echigo", "Kai", "Shinano", "Mutsu", "Dewa", "Satsuma", "Nagato", "Tosa", "Izumo", "Yamato", "Settsu", "Hizen"]},
    {name: "India", source: `${W}: historical regions of India`, regions: ["Bengal", "Punjab", "Gujarat", "Rajputana", "Deccan", "Malabar", "Coromandel", "Awadh", "Bihar", "Orissa", "Konkan", "Mysore", "Assam", "Berar"]},
    {name: "Korea", source: `${W}: Eight Provinces of Korea`, regions: ["Gyeonggi", "Chungcheong", "Jeolla", "Gyeongsang", "Gangwon", "Hwanghae", "Pyeongan", "Hamgyeong", "Jeju", "Ulleungdo", "Gaeseong", "Ganghwa"]},
    {name: "Iran", source: `${W}: historical regions of Iran`, regions: ["Fars", "Khorasan", "Kerman", "Sistan", "Khuzestan", "Gilan", "Mazandaran", "Isfahan", "Lorestan", "Hamadan", "Yazd", "Gorgan", "Qom"]},
    {name: "Turkey", source: `${W}: historical regions of Anatolia`, regions: ["Bithynia", "Lydia", "Caria", "Lycia", "Pamphylia", "Cilicia", "Cappadocia", "Galatia", "Paphlagonia", "Pontus", "Phrygia", "Pisidia", "Mysia", "Ionia"]},
    {name: "Thailand", source: `${W}: monthon of Siam`, regions: ["Phayap", "Udon", "Isan", "Nakhon Ratchasima", "Phitsanulok", "Nakhon Sawan", "Krung Kao", "Prachinburi", "Chanthaburi", "Ratchaburi", "Chumphon", "Nakhon Si Thammarat", "Phuket", "Pattani"]},
    {name: "Indonesia", source: `${W}: historical regions of Indonesia`, regions: ["Aceh", "Riau", "Jambi", "Lampung", "Banten", "Priangan", "Banyumas", "Madura", "Bali", "Lombok", "Minahasa", "Maluku"]},
    {name: "Philippines", source: `${W}: historical provinces of the Philippines`, regions: ["Ilocos", "Cagayan", "Pangasinan", "Pampanga", "Bulacan", "Batangas", "Bicol", "Panay", "Cebu", "Leyte", "Samar", "Bohol", "Negros", "Zamboanga"]},
  ]},
  {name: "Africa", countries: [
    {name: "Egypt", source: `${W}: historical regions and governorates of Egypt`, regions: ["Beheira", "Gharbia", "Sharqia", "Faiyum", "Sinai", "Thebaid", "Siwa", "Kharga", "Dakhla", "Aswan", "Asyut", "Minya"]},
    {name: "Morocco", source: `${W}: historical regions of Morocco`, regions: ["Rif", "Souss", "Tafilalt", "Haouz", "Gharb", "Chaouia", "Doukkala", "Tadla", "Drâa", "Abda", "Zemmour", "Haha"]},
    {name: "Ethiopia", source: `${W}: provinces of Ethiopia (historical)`, regions: ["Tigray", "Begemder", "Gojjam", "Shewa", "Wollo", "Hararghe", "Kaffa", "Sidamo", "Gamu Gofa", "Arsi", "Bale", "Illubabor", "Wollega", "Semien"]},
    {name: "Nigeria", source: `${W}: historical states of Nigeria`, regions: ["Kano", "Katsina", "Zazzau", "Borno", "Sokoto", "Nupe", "Oyo", "Ife", "Edo", "Calabar", "Ijebu", "Igala"]},
    {name: "Ghana", source: `${W}: historical states of Ghana`, regions: ["Ashanti", "Fante", "Akyem", "Akuapem", "Dagbon", "Gonja", "Mamprusi", "Bono", "Denkyira", "Wassa", "Nzema", "Krobo"]},
    {name: "Tanzania", source: `${W}: historical regions of Tanzania`, regions: ["Zanzibar", "Pemba", "Kilimanjaro", "Usambara", "Unyamwezi", "Uhehe", "Ugogo", "Usukuma", "Bukoba", "Kilwa", "Tanga", "Ruvuma"]},
    {name: "South Africa", source: `${W}: historical regions of South Africa`, regions: ["Natal", "Transvaal", "Zululand", "Pondoland", "Griqualand", "Namaqualand", "Karoo", "Boland", "Overberg", "Highveld", "Lowveld", "Bushveld"]},
    {name: "Senegal", source: `${W}: historical kingdoms of Senegal`, regions: ["Cayor", "Baol", "Sine", "Saloum", "Walo", "Jolof", "Fouta Toro", "Casamance", "Bambouk", "Boundou", "Niani"]},
    {name: "Madagascar", source: `${W}: historical regions of Madagascar`, regions: ["Imerina", "Betsileo", "Menabe", "Boina", "Androy", "Mahafaly", "Antanosy", "Vakinankaratra", "Sihanaka", "Bezanozano", "Betsimisaraka", "Antakarana"]},
  ]},
  {name: "North America", countries: [
    {name: "United States", source: `${W}: historical regions of the United States`, regions: ["New England", "Chesapeake", "Piedmont", "Appalachia", "Ozarks", "Great Plains", "Black Hills", "Mojave", "Bluegrass", "Low Country", "Palouse", "Panhandle"]},
    {name: "Canada", source: `${W}: historical regions of Canada`, regions: ["Acadia", "Gaspésie", "Saguenay", "Laurentides", "Muskoka", "Niagara", "Labrador", "Klondike", "Cariboo", "Okanagan", "Assiniboia", "Rupert's Land"]},
    {name: "Mexico", source: `${W}: historical regions of Mexico`, regions: ["Yucatán", "Oaxaca", "Chiapas", "Sonora", "Chihuahua", "Jalisco", "Michoacán", "Veracruz", "Puebla", "Anáhuac", "Huasteca", "Bajío", "Tabasco"]},
    {name: "Guatemala", source: `${W}: departments of Guatemala`, regions: ["Petén", "Verapaz", "Quiché", "Izabal", "Escuintla", "Sololá", "Huehuetenango", "Totonicapán", "Chiquimula", "Sacatepéquez", "Retalhuleu"]},
    {name: "Cuba", source: `${W}: historical provinces of Cuba`, regions: ["Oriente", "Camagüey", "Las Villas", "Matanzas", "La Habana", "Pinar del Río", "Isla de Pinos", "Escambray", "Baracoa", "Zapata", "Remedios"]},
    {name: "Honduras", source: `${W}: departments of Honduras`, regions: ["Mosquitia", "Olancho", "Copán", "Comayagua", "Yoro", "Choluteca", "Lempira", "Intibucá", "Atlántida", "Islas de la Bahía", "Santa Bárbara", "El Paraíso"]},
    {name: "Panama", source: `${W}: provinces of Panama`, regions: ["Darién", "Veraguas", "Chiriquí", "Coclé", "Herrera", "Los Santos", "Bocas del Toro", "Guna Yala", "Azuero", "Portobelo", "Colón"]},
    {name: "Costa Rica", source: `${W}: regions of Costa Rica`, regions: ["Guanacaste", "Puntarenas", "Limón", "Cartago", "Heredia", "Alajuela", "Nicoya", "Talamanca", "Sarapiquí", "Tortuguero", "Osa", "San Carlos"]},
  ]},
  {name: "South America", countries: [
    {name: "Brazil", source: `${W}: captaincies and provinces of Brazil`, regions: ["Bahia", "Pernambuco", "Minas Gerais", "São Paulo", "Goiás", "Mato Grosso", "Pará", "Maranhão", "Ceará", "Paraíba", "Rio Grande do Sul", "Santa Catarina", "Amazonas"]},
    {name: "Argentina", source: `${W}: historical regions of Argentina`, regions: ["Patagonia", "Pampa", "Cuyo", "Chaco", "Misiones", "Entre Ríos", "Corrientes", "Tucumán", "Salta", "Jujuy", "Córdoba", "Santa Fe", "Neuquén", "Chubut"]},
    {name: "Chile", source: `${W}: historical provinces of Chile`, regions: ["Atacama", "Tarapacá", "Antofagasta", "Coquimbo", "Aconcagua", "Maule", "Biobío", "Araucanía", "Valdivia", "Chiloé", "Magallanes", "Aysén"]},
    {name: "Peru", source: `${W}: historical regions of Peru`, regions: ["Cusco", "Arequipa", "Cajamarca", "Puno", "Ayacucho", "Huánuco", "Junín", "Loreto", "Piura", "Tumbes", "Moquegua", "Ica", "Lambayeque"]},
    {name: "Colombia", source: `${W}: historical regions of Colombia`, regions: ["Antioquia", "Cundinamarca", "Boyacá", "Santander", "Cauca", "Nariño", "Tolima", "Huila", "Magdalena", "Bolívar", "Chocó", "Guajira"]},
    {name: "Venezuela", source: `${W}: historical provinces of Venezuela`, regions: ["Zulia", "Lara", "Falcón", "Carabobo", "Aragua", "Miranda", "Barinas", "Apure", "Guayana", "Mérida", "Táchira", "Cumaná"]},
    {name: "Bolivia", source: `${W}: historical regions of Bolivia`, regions: ["Potosí", "Chuquisaca", "Oruro", "Cochabamba", "Santa Cruz", "Beni", "Pando", "Tarija", "Yungas", "Chiquitos", "Moxos"]},
    {name: "Ecuador", source: `${W}: provinces of Ecuador`, regions: ["Pichincha", "Guayas", "Manabí", "Esmeraldas", "Imbabura", "Chimborazo", "Azuay", "Loja", "Cañar", "Tungurahua", "Galápagos"]},
    {name: "Paraguay", source: `${W}: departments of Paraguay`, regions: ["Guairá", "Itapúa", "Caaguazú", "Concepción", "Amambay", "Ñeembucú", "Paraguarí", "Cordillera", "Caazapá", "Alto Paraná", "Canindeyú"]},
  ]},
  {name: "Oceania", countries: [
    {name: "Australia", source: `${W}: regions of Australia`, regions: ["New South Wales", "Victoria", "Queensland", "Tasmania", "Riverina", "Gippsland", "Kimberley", "Pilbara", "Arnhem Land", "Nullarbor", "Wimmera", "Darling Downs"]},
    {name: "New Zealand", source: `${W}: regions and provinces of New Zealand`, regions: ["Northland", "Waikato", "Taranaki", "Hawke's Bay", "Wairarapa", "Bay of Plenty", "Nelson", "Marlborough", "Canterbury", "Otago", "Southland", "Westland", "Fiordland"]},
    {name: "Papua New Guinea", source: `${W}: provinces of Papua New Guinea`, regions: ["Papua", "Sepik", "Madang", "Morobe", "Manus", "Milne Bay", "New Ireland", "New Britain", "Bougainville", "Enga", "Chimbu", "Oro"]},
    {name: "Fiji", source: `${W}: provinces of Fiji`, regions: ["Ba", "Bua", "Cakaudrove", "Kadavu", "Lau", "Lomaiviti", "Macuata", "Nadroga", "Naitasiri", "Namosi", "Ra", "Rewa", "Serua", "Tailevu"]},
    {name: "Samoa", source: `${W}: districts of Samoa`, regions: ["Tuamasaga", "Aʻana", "Aiga-i-le-Tai", "Atua", "Vaʻa-o-Fonoti", "Faʻasaleleaga", "Gagaʻemauga", "Gagaʻifomauga", "Vaisigano", "Satupaʻitea", "Palauli"]},
    {name: "Vanuatu", source: `${W}: islands of Vanuatu`, regions: ["Espiritu Santo", "Malakula", "Efate", "Erromango", "Tanna", "Ambae", "Pentecost", "Epi", "Maewo", "Gaua", "Aneityum", "Ambrym"]},
    {name: "Solomon Islands", source: `${W}: islands of the Solomon Islands`, regions: ["Guadalcanal", "Malaita", "Isabel", "Choiseul", "Makira", "New Georgia", "Rennell", "Temotu", "Shortland", "Nggela", "Vella Lavella", "Kolombangara"]},
    {name: "Kiribati", source: `${W}: islands of Kiribati`, regions: ["Tarawa", "Abaiang", "Butaritari", "Makin", "Marakei", "Maiana", "Abemama", "Kuria", "Nonouti", "Tabiteuea", "Beru", "Onotoa", "Kiritimati"]},
    {name: "Palau", source: `${W}: states of Palau`, regions: ["Koror", "Melekeok", "Airai", "Peleliu", "Angaur", "Kayangel", "Ngarchelong", "Ngaraard", "Ngiwal", "Aimeliik", "Ngatpang", "Sonsorol"]},
  ]},
];

/** Pangea's one landmass and its realms: names invented for this project (T179). */
export const ATLANTIS: LoreAtlantis = {name: "Atlantis", realms: [
  {name: "Valmareth", regions: ["Coraeholm", "Velera", "Pyreimar", "Peluane", "Fengarth", "Yliadra", "Lyiamon", "Lunyrell", "Voraelune", "Grilune", "Zariafen"]},
  {name: "Ostrelune", regions: ["Xanoudun", "Falathir", "Lyofen", "Yleidor", "Xanra", "Urynel", "Lirylis", "Yskiodell", "Xanowick", "Duniowick"]},
  {name: "Kesparine", regions: ["Pyredun", "Galyhaven", "Lyorin", "Ithemoor", "Kyanor", "Ulveros", "Fenaemar", "Lyaeven", "Essathir", "Orriarith", "Kyeimon", "Aelyven"]},
  {name: "Thallowen", regions: ["Dunumon", "Falalan", "Yskamoor", "Halousk", "Joriaholm", "Ashedun", "Ememoor", "Bryvik", "Pyrytal", "Lunelis"]},
  {name: "Merivane", regions: ["Fyrimoor", "Grioustad", "Iraequay", "Aelelan", "Kaliodun", "Lyimos", "Thalohaven", "Draehaven", "Kalaerin", "Myreivik", "Liruquay"]},
  {name: "Coralith", regions: ["Zephemoor", "Nimamon", "Aeleinel", "Ylarith", "Orrioven", "Kyiahaven", "Orriodra", "Rynvale", "Caludell", "Galyfen"]},
  {name: "Duskaran", regions: ["Xaniwick", "Faleimar", "Thaladra", "Nimyquay", "Yloubel", "Griaeven", "Wyniaford", "Zareira", "Falagarth", "Nimiofen", "Nimisk", "Emiolune"]},
  {name: "Silvanthe", regions: ["Selaerith", "Galamoor", "Hyiolan", "Haleven", "Pyriagarth", "Morstad", "Peliost", "Lyialan", "Pyrelle", "Rhoaeven", "Griabel"]},
  {name: "Aureliskar", regions: ["Calithir", "Nimialune", "Toreven", "Ylureth", "Wynoumoor", "Ashaemon", "Rhoemoor", "Uryaedor", "Jorafen", "Lyylune"]},
  {name: "Brinmoor", regions: ["Golemoor", "Queliaros", "Orreiven", "Fyrireth", "Velabel", "Wesodra", "Eldunor", "Emost", "Zephatal", "Lunosk"]},
  {name: "Velquessa", regions: ["Faleilis", "Faleira", "Kesywick", "Ashosk", "Xantal", "Thaledun", "Ashiora", "Beliastad", "Morivik", "Rynustad"]},
  {name: "Nerathis", regions: ["Bryotal", "Bryiodra", "Galstad", "Fenousar", "Ashoudun", "Calora", "Rynevale", "Dralis", "Halouwyn", "Cormere"]},
  {name: "Ombrevale", regions: ["Fenalune", "Tavebel", "Fyromar", "Essiathas", "Wynereth", "Orrerith", "Kalorith", "Kesimar", "Halaquay", "Caliadra", "Griask", "Hyavik"]},
  {name: "Pellucine", regions: ["Yskelle", "Nyronor", "Voriarith", "Sarrin", "Jorianel", "Ashuwick", "Haliawyn", "Eldilis", "Yskasar", "Myriolan"]},
  {name: "Quorvane", regions: ["Doravale", "Orrivane", "Liriasar", "Hesuvale", "Rhoiamar", "Hyaost", "Ulveigarth", "Iriahaven", "Fenenor", "Zephthas", "Joraenel"]},
  {name: "Rhydacene", regions: ["Pelaerith", "Joriamoor", "Rynuwick", "Galquay", "Quelamere", "Thalelis", "Toriawick", "Pelomar", "Nimubel", "Ashquay", "Ossalan", "Jorynel", "Kaloureth"]},
  {name: "Saltharro", regions: ["Hesoumos", "Fyrefen", "Zephidun", "Kyestad", "Myromere", "Ulvomoor", "Fyrouquay", "Xaneivik", "Kesydra", "Ashcairn", "Hyiovale", "Fyriawyn"]},
  {name: "Ulmorrah", regions: ["Emstad", "Dunaevik", "Ilyiford", "Torufen", "Pelubel", "Sariadra", "Uryostad", "Hyost", "Wynmarsh", "Velvik", "Dunoura"]},
  {name: "Vesperon", regions: ["Belolis", "Eldiavik", "Nyriosar", "Hesibel", "Caelcairn", "Peliadun", "Nimiara", "Nyribel", "Bryousk", "Eldiamon"]},
  {name: "Ysmerial", regions: ["Ossthir", "Tavasar", "Ylyrin", "Urydra", "Yloureth", "Quelarith", "Hesreth", "Nyriomar", "Ulveimar", "Moriolan", "Jorynor"]},
  {name: "Zephrane", regions: ["Pyrecairn", "Tavibel", "Merarith", "Doraelan", "Calwick", "Belidra", "Hesireth", "Seludra", "Seliafen", "Nimiowyn", "Kesiostad", "Ilyoumos", "Orroquay"]},
  {name: "Halcyrene", regions: ["Hyoufen", "Draovale", "Draourin", "Corouvale", "Vorythir", "Torioquay", "Essouthir", "Irivik", "Sariaost", "Iriaholm"]},
  {name: "Ithmorra", regions: ["Hywick", "Galoven", "Zephymon", "Lirulune", "Emiadra", "Dorougarth", "Draumoor", "Wesyros", "Morywyn", "Doruros", "Kaloumere"]},
  {name: "Lunaveth", regions: ["Ulvoutal", "Lyathir", "Weseiholm", "Velaesar", "Lirionor", "Nimeivale", "Urydell", "Rynionel", "Halaeholm", "Liriadell", "Ossuthir", "Meraethas", "Fyrolle"]},
]};

/** [designed] The salt of the naming stream: names never draw from the game's or a seat's RNG. */
export const LORE_SALT = 0x6c6f7265;

/** The naming stream of a game: a sub-stream of its seed, so no other stream is read or advanced. */
export function loreRng(seed: number): DeterministicRng {
  return DeterministicRng.subStream(seed, LORE_SALT);
}

/** The pool a map's shape calls for: one landmass is Pangea (Atlantis), more are Continents. */
export function lorePoolFor(map: GameMap): LorePool {
  if (!map.landmasses || map.landmasses.length === 0) throw new Error("lore names need a map with landmasses");
  return map.landmasses.length === 1 ? "atlantis" : "continents";
}

interface Source {readonly name: string; readonly regions: readonly string[]}
interface Unit {readonly id: string; readonly provinces: readonly string[]}

const bySize = (a: Unit, b: Unit) => b.provinces.length - a.provinces.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Names `units` from `pool`, as T94 ranks islands: draw distinct sources, rank them by region
 * count, give the biggest unit the source with most regions, and draw each unit's provinces
 * without repetition from its source's regions. Throws rather than repeat a name.
 */
function nameUnits(rng: DeterministicRng, pool: readonly Source[], units: readonly Unit[], what: string,
  out: {islands: Map<string, string>; provinces: Map<string, string>}): void {
  if (units.length > pool.length) throw new Error(`${what} names at most ${pool.length} macroregions, not ${units.length}`);
  const drawn = rng.shuffled(pool).slice(0, units.length).sort((a, b) => b.regions.length - a.regions.length);
  [...units].sort(bySize).forEach((unit, rank) => {
    const source = drawn[rank]!;
    if (unit.provinces.length > source.regions.length) throw new Error(`${source.name} names at most ${source.regions.length} regions, not ${unit.provinces.length}`);
    out.islands.set(unit.id, source.name);
    const regions = rng.shuffled(source.regions);
    unit.provinces.forEach((pid, i) => out.provinces.set(pid, regions[i]!));
  });
}

/**
 * T179: names a Continents or Pangea map from `rng`, its own stream (`loreRng(seed)`).
 * Continents: distinct continents for landmasses (the landmass with most macroregions takes the
 * continent with most countries), distinct countries for macroregions, regions for provinces.
 * Pangea: the one landmass is Atlantis, its macroregions take Atlantis realms. Only names
 * change: ids, geometry, adjacency, bonuses and membership are copied unchanged.
 */
export function nameMap(map: GameMap, rng: DeterministicRng, pool: LorePool = lorePoolFor(map)): GameMap {
  const landmasses = map.landmasses ?? [];
  if (landmasses.length === 0) throw new Error("lore names need a map with landmasses");
  const unitsOf = (ids: readonly string[]): Unit[] => ids.map((id) => {
    const island = map.islands.find((i) => i.id === id);
    if (!island) throw new Error(`unknown macroregion '${id}'`);
    return island;
  });
  const out = {islands: new Map<string, string>(), provinces: new Map<string, string>(), landmasses: new Map<string, string>()};
  if (pool === "atlantis") {
    if (landmasses.length !== 1) throw new Error(`Atlantis names one landmass, not ${landmasses.length}`);
    out.landmasses.set(landmasses[0]!.id, ATLANTIS.name);
    nameUnits(rng, ATLANTIS.realms, unitsOf(landmasses[0]!.macroregions), ATLANTIS.name, out);
  } else {
    if (landmasses.length > CONTINENTS.length) throw new Error(`continents name at most ${CONTINENTS.length} landmasses, not ${landmasses.length}`);
    const continents = rng.shuffled(CONTINENTS).slice(0, landmasses.length).sort((a, b) => b.countries.length - a.countries.length);
    const ranked = [...landmasses].sort((a, b) => b.macroregions.length - a.macroregions.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    ranked.forEach((lm, rank) => {
      const continent = continents[rank]!;
      out.landmasses.set(lm.id, continent.name);
      nameUnits(rng, continent.countries, unitsOf(lm.macroregions), continent.name, out);
    });
  }
  const named = (names: Map<string, string>, id: string) => {
    const name = names.get(id);
    if (name === undefined) throw new Error(`no lore name for '${id}'`);
    return name;
  };
  return {
    ...map,
    provinces: map.provinces.map((p) => ({...p, name: named(out.provinces, p.id)})),
    islands: map.islands.map((i) => ({...i, name: named(out.islands, i.id)})),
    landmasses: landmasses.map((lm) => ({...lm, name: named(out.landmasses, lm.id)})),
  };
}
