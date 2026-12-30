import type { LucideIcon } from 'lucide-react';
import { Camera, Utensils, Mountain, Waves, Sunrise, Star, Snowflake } from 'lucide-react';

// Static content for the /destinations/[slug] guide pages.
//
// Images under /images/destinations/<slug>/ are self-hosted copies of freely
// licensed Wikimedia Commons photos — their authors and licences live in
// lib/photo-credits.ts and are shown at the bottom of each page. Any new
// Commons photo added here needs a matching credit entry.

export type Destination = {
  name: string;
  slug: string;
  image: string;
  /** Photos for this guide's card and the top of its page, shown in turn: [what it shows, photo]. Without them it is just `image`. */
  cardPhotos?: [string, string][];
  description: string;
  location: string;
  bestTime: string;
  culture: {
    title: string;
    description: string;
    highlights: string[];
  };
  bestThings: {
    title: string;
    items: { icon: LucideIcon; name: string; description: string }[];
  };
  gallery: { src: string; alt: string }[];
  tips: string[];
  nearbyDestinations: string[];
  intro?: string[];
  whyVisit?: { text: string; highlights: string[] };
  /** `facts`: ticket, opening hours and time needed, in one line. */
  topPlaces?: { name: string; description: string; image?: string; facts?: string }[];
  adventure?: { text: string; activities: string[]; treks?: string[] };
  food?: { text: string; dishes: string[] };
  seasons?: { name: string; months: string; points: string[] }[];
  faqs?: { q: string; a: string }[];
  dayTrips?: { name: string; distance: string; text: string }[];
  plan?: { text: string; days: { title: string; parts: [string, string[]][] }[]; note?: string };
  reach?: { from: string; ways: { name: string; time: string; fare: string; text: string; best: string }[]; tip: string };
  cost?: { text: string; rows: [string, string, string][]; total: [string, string]; tips: string[] };
  /** A look of its own for this guide, see guide.module.css. */
  theme?: 'udaipur' | 'dharamshala' | 'jibhi';
  /** Other places the guide is about, "McLeodganj and Triund". Shown under the name. */
  also?: string;
  /** One trek worth its own section. `stages` are the parts of the climb, from the bottom up. */
  trek?: {
    name: string;
    text: string[];
    photo: { src: string; alt: string };
    facts: [string, string][];
    rule: { title: string; points: string[]; camping: string };
    stages: { name: string; text: string }[];
    /** A second trek from the same start, shown beside the first. `title` is for both, `choose` says which one to pick. */
    pair?: { title: string; choose: string; name: string; text: string[]; photo: { src: string; alt: string }; facts: [string, string][] };
    carry: string[];
    safety: string[];
  };
  altitude?: string;
  nearestAirport?: string;
  idealDuration?: string;
};

const img = (slug: string, name: string) => `/images/destinations/${slug}/${name}.webp`;

// Freely licensed photos on Wikimedia Commons, credited in lib/photo-credits.ts
const udaipur = {
  cityPalace: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/79/City_Palace_from_Lake_Pichola_%2851728297963%29.jpg/1280px-City_Palace_from_Lake_Pichola_%2851728297963%29.jpg",
  dusk: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Oct2025._Sunset_over_Lake_Pichola%2C_Udaipur%2C_India_06.jpg/1280px-Oct2025._Sunset_over_Lake_Pichola%2C_Udaipur%2C_India_06.jpg",
  jagdish: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Udaipur_Jagdish_Temple_Side_View.jpg/1280px-Udaipur_Jagdish_Temple_Side_View.jpg",
  ambrai: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Ambrai_ghat.jpg/1280px-Ambrai_ghat.jpg",
  gangaur: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/34/Uda%C3%AFpur-VPL_05-Gangaur_gh%C3%A2ts-20131013.jpg/1280px-Uda%C3%AFpur-VPL_05-Gangaur_gh%C3%A2ts-20131013.jpg",
  bagore: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/20191207_Bagore_Ki_Haveli%2C_Udaipur%2C_0647_7056.jpg/1280px-20191207_Bagore_Ki_Haveli%2C_Udaipur%2C_0647_7056.jpg",
  fatehSagar: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9f/Sunset_over_Fateh_Sagar%2C_Udaipur_%28S1110471%29.jpg/1280px-Sunset_over_Fateh_Sagar%2C_Udaipur_%28S1110471%29.jpg",
  saheliyon: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Saheliyon-ki-Bari%2C_Udaipur%2C_India_%2854345395621%29.jpg/1280px-Saheliyon-ki-Bari%2C_Udaipur%2C_India_%2854345395621%29.jpg",
  sajjangarh: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Sajjangarh_Monsoon_Palace_at_dusk%2C_Udaipur%2C_Rajasthan%2C_India.jpg/1280px-Sajjangarh_Monsoon_Palace_at_dusk%2C_Udaipur%2C_Rajasthan%2C_India.jpg",
  sunset: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Lake_Pichola_at_sunset%2C_Udaipur%2C_Rajasthan%2C_India.jpg/1280px-Lake_Pichola_at_sunset%2C_Udaipur%2C_Rajasthan%2C_India.jpg",
  lakePalace: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/The_Taj_Lake_Palace_on_Lake_Pichola%2C_Udaipur_%2854347929705%29.jpg/1280px-The_Taj_Lake_Palace_on_Lake_Pichola%2C_Udaipur_%2854347929705%29.jpg",
  jagMandir: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/Jag_Mandir_Palace%2C_Udaipur.jpg/1280px-Jag_Mandir_Palace%2C_Udaipur.jpg",
  fresco: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Fresco%2C_Bagore_Ki_Haveli%2C_Udaipur%2C_20191207_0651_7068_DxO.jpg/1280px-Fresco%2C_Bagore_Ki_Haveli%2C_Udaipur%2C_20191207_0651_7068_DxO.jpg",
  kumbhalgarh: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/2nd_longest_fort_wall_of_Kumbhalgarh_fort.jpg/1280px-2nd_longest_fort_wall_of_Kumbhalgarh_fort.jpg",
  ranakpur: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Ranakpur_Jain_Temple_%2854340858042%29.jpg/1280px-Ranakpur_Jain_Temple_%2854340858042%29.jpg",
};

const dharamshala = {
  triund: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Triund%2C_Dharamsala.jpg/1280px-Triund%2C_Dharamsala.jpg",
  ridge: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Triund_Hill_Top.jpg/1280px-Triund_Hill_Top.jpg",
  evening: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/Beautiful_evening_at_Triund_%2816285399662%29.jpg/1280px-Beautiful_evening_at_Triund_%2816285399662%29.jpg",
  waterfall: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Bhagsu_Waterfall%2C_Mcleodganj%2C_Himachal_Pradesh.jpg/1280px-Bhagsu_Waterfall%2C_Mcleodganj%2C_Himachal_Pradesh.jpg",
  temple: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Interior_of_Main_Monks%27_Hall_-_Tsuglagkhang_Complex_-_McLeod_Ganj_-_Himachal_Pradesh_-_India_%2826171197073%29.jpg/1280px-Interior_of_Main_Monks%27_Hall_-_Tsuglagkhang_Complex_-_McLeod_Ganj_-_Himachal_Pradesh_-_India_%2826171197073%29.jpg",
  market: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Street_Scene_-_McLeod_Ganj_-_Himachal_Pradesh_-_India_%2826750309786%29.jpg/1280px-Street_Scene_-_McLeod_Ganj_-_Himachal_Pradesh_-_India_%2826750309786%29.jpg",
  church: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/St._John_in_the_Wilderness%2C_McLeodGanj.jpg/1280px-St._John_in_the_Wilderness%2C_McLeodGanj.jpg",
  norbulingka: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/Dharamsala-Norbulingka-34-2016-gje.jpg/1280px-Dharamsala-Norbulingka-34-2016-gje.jpg",
  gyuto: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Gyuto_Monastery.jpg/1280px-Gyuto_Monastery.jpg",
  snow: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Snow_laden_street_of_McLeod_Ganj.jpg/1280px-Snow_laden_street_of_McLeod_Ganj.jpg",
  paints: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Dharamsala-Norbulingka-07b-Thangkaschule-2016-gje.jpg/1280px-Dharamsala-Norbulingka-07b-Thangkaschule-2016-gje.jpg",
  kangraFort: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/Ranjit_Singh_Gate%2C_Kangra_Fort_02.JPG/1280px-Ranjit_Singh_Gate%2C_Kangra_Fort_02.JPG",
  tents: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Triund_%2822356802630%29.jpg/1280px-Triund_%2822356802630%29.jpg",
  group: 'https://res.cloudinary.com/dumhqc5k6/image/upload/v1794422421/trips/u8yioepu78jcfzrxakcl.jpg', // our own
};

const jibhi = {
  lake: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Serolsar_Lake_2.jpg/1280px-Serolsar_Lake_2.jpg",
  lakeWide: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cf/Jibhi_Sarosar_lake_and_temple_01.jpg/1280px-Jibhi_Sarosar_lake_and_temple_01.jpg",
  bridge: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Jibhi_Bridge.jpg/1280px-Jibhi_Bridge.jpg",
  kothi: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Chehni_Kothi.png/1280px-Chehni_Kothi.png",
  river: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/TirthanRiver.jpg/1280px-TirthanRiver.jpg",
  peaks: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/A_view_of_the_Himalayas_at_Jalori_pass_Himachal_Pradesh_India.jpg/1280px-A_view_of_the_Himalayas_at_Jalori_pass_Himachal_Pradesh_India.jpg",
  waterfall: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Jibhi_Waterfall%2C_Jibhi%2C_Himachal_Pradesh.jpg/1280px-Jibhi_Waterfall%2C_Jibhi%2C_Himachal_Pradesh.jpg",
  jalori: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Jalori_Pass.jpg/1280px-Jalori_Pass.jpg",
  budhiNagin: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/Jibhi_Sarosar_lake_and_temple_02.jpg/1280px-Jibhi_Sarosar_lake_and_temple_02.jpg",
  raghupur: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Raghupur_Fort_in_Himachal_Pradesh_01.jpg/1280px-Raghupur_Fort_in_Himachal_Pradesh_01.jpg",
  shoja: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Way_towards_Forest_Rest_House_at_Sohja.jpg/1280px-Way_towards_Forest_Rest_House_at_Sohja.jpg",
  shringaRishi: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Sharinga_Rishi_Temple.jpg/1280px-Sharinga_Rishi_Temple.jpg",
  pond: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Pond_on_th_hill.jpg/1280px-Pond_on_th_hill.jpg",
  fagli: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7e/Jibhi_Beeth_2020.jpg/1280px-Jibhi_Beeth_2020.jpg",
  house: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Kath-_Kuni_House.jpg/1280px-Kath-_Kuni_House.jpg",
  sheep: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Sheep_flock_grazing.jpg/1280px-Sheep_flock_grazing.jpg",
  snow: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/Snow_in_Jibhi_%2897467%29.jpg/1280px-Snow_in_Jibhi_%2897467%29.jpg",
  gorge: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/Trekking_Bridge.jpg/1280px-Trekking_Bridge.jpg",
};

export const destinationsData: Record<string, Destination> = {
  'manali': {
    name: 'Manali',
    slug: 'manali',
    image: 'https://d2rdhxfof4qmbb.cloudfront.net/wp-content/uploads/2024/09/Manali_City.jpg',
    cardPhotos: [
      ['Hadimba Devi Temple', 'https://s7ap1.scene7.com/is/image/incredibleindia/hidimba-temple-manali-himachal-pradesh-1-musthead-hero?qlt=82&ts=1726730732148'],
      ['Solang Valley', img('solang', 'winter-paragliding')],
      ['Rohtang Pass', 'https://s7ap1.scene7.com/is/image/incredibleindia/rohtang-pass-manali-himachal-pradesh-1-attr-hero?qlt=82&ts=1726730701545'],
      ['Atal Tunnel', img('solang', 'atal-tunnel')],
    ],
    description: 'Nestled in the Pir Panjal and Dhauladhar ranges of the Himalayas, Manali is a breathtaking hill station that offers stunning landscapes, adventure activities, and rich cultural experiences.',
    location: 'Kullu district, Himachal Pradesh',
    bestTime: 'March to June, October to February',
    culture: {
      title: 'Rich Himalayan Culture',
      description: 'Manali is home to a vibrant mix of cultures with influences from Tibetan, Himachali, and Punjabi traditions. The region celebrates numerous festivals throughout the year, with colorful fairs, traditional music, and dance performances.',
      highlights: [
        'Traditional Himachali architecture with wooden houses',
        'Tibetan monasteries and Buddhist influence',
        'Local handicrafts including woolen shawls and carpets',
        'Folk music and dance performances',
        'Temple festivals and religious ceremonies',
        'Warm hospitality of the mountain people'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Mountain, name: 'Adventure Sports', description: 'Paragliding, skiing, river rafting, ziplining, and trekking in the Himalayas' },
        { icon: Camera, name: 'Scenic Views', description: 'Visit Rohtang Pass, Solang Valley, Hadimba Temple, and Jogini Falls' },
        { icon: Utensils, name: 'Local Cuisine', description: 'Try traditional dishes like Dham, Sidu, Trout fish, and local apple products' },
        { icon: Sunrise, name: 'Nature Experiences', description: 'Vashisht hot springs, apple orchards, pine forests, and mountain trekking' }
      ]
    },
    gallery: [
      { src: 'https://s7ap1.scene7.com/is/image/incredibleindia/hidimba-temple-manali-himachal-pradesh-1-musthead-hero?qlt=82&ts=1726730732148', alt: 'Hadimba Devi Temple, Manali' },
      { src: 'https://discoverkullumanali.in/wp-content/uploads/2020/11/Solang-valley-in-Manali-1089x530.jpg', alt: 'Paragliding over Solang Valley' },
      { src: 'https://s7ap1.scene7.com/is/image/incredibleindia/rohtang-pass-manali-himachal-pradesh-1-attr-hero?qlt=82&ts=1726730701545', alt: 'Rohtang Pass' },
      { src: 'https://apnayatra.com/wp-content/uploads/2025/03/Jogini-Waterfalls-Manali-3.jpg', alt: 'Jogini Waterfall' },
      { src: 'https://d2rdhxfof4qmbb.cloudfront.net/wp-content/uploads/2024/09/Manali_City.jpg', alt: 'Manali town below snow-capped peaks' }
    ],
    tips: [
      'Carry warm clothing throughout the year — even summer evenings get cold.',
      'Book hotels and activities early during peak season (May–June, Dec–Jan).',
      'Rohtang Pass needs an online vehicle permit and is closed on Tuesdays and through winter — check before you go.',
      'Stay hydrated when travelling to higher altitudes like Rohtang.',
      'Respect local customs and religious sites.',
      'Carry some cash when visiting remote areas — ATMs are limited.',
      'Check weather and road conditions before heading up to Rohtang or through the Atal Tunnel.'
    ],
    nearbyDestinations: ['Solang Valley', 'Rohtang Pass', 'Sissu', 'Kasol', 'Kullu', 'Naggar', 'Jibhi', 'Tirthan Valley', 'Spiti'],
    altitude: '~2,050 m above sea level',
    nearestAirport: 'Bhuntar Airport (~50 km)',
    idealDuration: '4 to 6 days',
    intro: [
      "Nestled in the heart of the Himalayas, Manali is one of India's most loved hill stations and a dream destination for nature lovers, adventure seekers, honeymooners, and backpackers. Surrounded by snow-capped peaks, dense pine forests, flowing rivers, and picturesque valleys, it's the perfect escape from busy city life.",
      'Located in the Kullu district of Himachal Pradesh at roughly 2,050 metres above sea level, Manali is the gateway to iconic spots like Rohtang Pass, Solang Valley, Sissu, Atal Tunnel, and Leh-Ladakh. Whether you want thrilling adventure sports, peaceful mountain views, vibrant local culture, or a relaxed family holiday, Manali has something for everyone.'
    ],
    whyVisit: {
      text: 'Manali combines breathtaking natural beauty with exciting outdoor experiences. From snow-covered landscapes in winter to lush green valleys in summer, every season offers a completely different charm.',
      highlights: [
        'Stunning Himalayan mountain views',
        'Famous Solang Valley adventure activities',
        'Scenic drives through Rohtang Pass and Atal Tunnel',
        'Ancient temples and cultural landmarks',
        'Riverside cafés and vibrant markets',
        'Snowfall experiences in winter',
        'Trekking routes for beginners and pros',
        'A romantic getaway for couples'
      ]
    },
    topPlaces: [
      { name: 'Hadimba Devi Temple', description: 'Built in 1553 amidst towering cedar forests, this iconic temple is known for its unique wooden pagoda-style architecture and peaceful surroundings. A must-visit in Manali.', image: 'https://s7ap1.scene7.com/is/image/incredibleindia/hidimba-temple-manali-himachal-pradesh-1-musthead-hero?qlt=82&ts=1726730732148' },
      { name: 'Solang Valley', description: 'The adventure capital of Manali — paragliding, ziplining, ATV rides, skiing, snowboarding, and ropeway rides all in one stunning valley.', image: 'https://discoverkullumanali.in/wp-content/uploads/2020/11/Solang-valley-in-Manali-1089x530.jpg' },
      { name: 'Rohtang Pass', description: 'At about 3,980 m (over 13,000 ft), Rohtang offers breathtaking panoramic views of glaciers, mountains and valleys. One of the most popular day trips from Manali (permit required).', image: 'https://s7ap1.scene7.com/is/image/incredibleindia/rohtang-pass-manali-himachal-pradesh-1-attr-hero?qlt=82&ts=1726730701545' },
      { name: 'Jogini Waterfall', description: 'A scenic trek from Vashisht village through pine forests and orchards leads to this beautiful waterfall — perfect for photography and nature lovers.', image: 'https://apnayatra.com/wp-content/uploads/2025/03/Jogini-Waterfalls-Manali-3.jpg' },
      { name: 'Old Manali', description: 'Famous for its relaxed atmosphere, charming cafés, live music venues and backpacker culture — a completely different vibe from the main town.' },
      { name: 'Vashisht Hot Springs', description: 'Natural sulphur hot-water baths beside the old Vashisht temple, a short drive or walk across the Beas from Manali.' },
      { name: 'Manu Temple', description: 'Dedicated to Sage Manu, this historic temple is an important cultural and spiritual landmark set in the quiet surroundings of Old Manali.' }
    ],
    adventure: {
      text: "Manali is one of India's leading adventure tourism destinations, with activities for every thrill level.",
      activities: [
        'Paragliding in Solang Valley',
        'River rafting on the Beas River',
        'Skiing and snowboarding in winter',
        'Mountain biking trails',
        'Ziplining and rope activities',
        'ATV rides',
        'Camping under the stars',
        'Himalayan trekking expeditions'
      ],
      treks: ['Hampta Pass Trek', 'Bhrigu Lake Trek', 'Beas Kund Trek', 'Chandrakhani Pass Trek']
    },
    food: {
      text: 'A trip to Manali is incomplete without experiencing local Himachali cuisine. The cafés of Old Manali also serve a wide range of international dishes.',
      dishes: ['Himachali Dham', 'Sidu', 'Babru', 'Trout Fish', 'Madra', 'Chha Gosht', 'Local apple cider & apple products', 'Fresh mountain honey']
    },
    seasons: [
      { name: 'Summer', months: 'March to June', points: ['Pleasant weather', 'Ideal for sightseeing', 'Peak adventure-sports season', 'Perfect for family vacations'] },
      { name: 'Monsoon', months: 'July to September', points: ['Lush green landscapes', 'Fewer crowds', 'Occasional landslides & road disruptions'] },
      { name: 'Winter', months: 'October to February', points: ['Snowfall season', 'Skiing & snow activities', 'Romantic atmosphere for couples', 'Spectacular mountain views'] }
    ],
    faqs: [
      { q: 'Is Manali worth visiting?', a: "Yes. Manali is one of India's most scenic mountain destinations and offers a perfect mix of nature, adventure, culture and relaxation." },
      { q: 'How many days are enough for Manali?', a: 'A 4 to 6-day trip is ideal for exploring the major attractions and nearby destinations.' },
      { q: 'Does Manali receive snowfall?', a: 'Yes. Snowfall typically occurs between December and February.' },
      { q: 'Is Manali suitable for family trips?', a: 'Absolutely. Families, couples, solo travellers and groups all enjoy Manali’s diverse experiences.' },
      { q: 'What is the nearest airport to Manali?', a: 'Bhuntar Airport near Kullu, around 50 km away, is the nearest airport. Most travellers reach Manali by overnight bus from Delhi or Chandigarh.' }
    ]
  },
  'mussorie': {
    name: 'Mussoorie',
    slug: 'mussorie',
    image: 'https://hblimg.mmtcdn.com/content/hubble/img/destimg/mmt/destination/m_Mussorrie_main_tv_destination_img_1_l_639_958.jpg',
    cardPhotos: [
      ['Mussoorie from Landour', img('landour', 'mussoorie-from-landour')],
      ['Kempty Falls', 'https://img.avianexperiences.com/attraction/68948e9d-be4b-4f88-8f61-e42de809c639'],
      ['Kellogg Church, Landour', img('landour', 'kellogg-church')],
    ],
    description: 'Known as the "Queen of the Hills", Mussoorie is a charming hill station in Uttarakhand offering colonial architecture, beautiful waterfalls, and panoramic views of the Himalayan ranges.',
    location: 'Dehradun district, Uttarakhand',
    bestTime: 'March to June, September to February',
    culture: {
      title: 'Colonial & Himalayan Heritage',
      description: "Mussoorie's culture is influenced by Garhwali traditions, colonial history, and modern tourism. The town's heritage buildings, churches, old libraries, and local markets reflect its rich significance as a British-era hill station.",
      highlights: [
        'Traditional Garhwali hospitality',
        'Colonial-era architecture',
        'Local handicrafts and souvenirs',
        'Historic churches and heritage buildings',
        'Seasonal festivals and cultural events',
        'Traditional Uttarakhand cuisine'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Camera, name: 'Scenic Viewpoints', description: 'Gun Hill, Lal Tibba, and Camel’s Back Road for panoramic Himalayan views' },
        { icon: Mountain, name: 'Nature & Adventure', description: 'Ropeway rides, trekking trails, ziplining, and waterfall exploration' },
        { icon: Utensils, name: 'Cafés & Local Food', description: 'Garhwali thali, Bal Mithai, momos, and cosy Landour cafés' },
        { icon: Sunrise, name: 'Heritage Walks', description: 'Mall Road, colonial bungalows, old churches, and Landour’s old-world charm' }
      ]
    },
    gallery: [
      { src: 'https://img.avianexperiences.com/attraction/68948e9d-be4b-4f88-8f61-e42de809c639', alt: 'Kempty Falls' },
      { src: 'https://s7ap1.scene7.com/is/image/incredibleindia/gun-hill-top-mussourie-uttarakhand-1-attr-hero?qlt=82&ts=1727352381893', alt: 'View from Gun Hill' },
      { src: 'https://media.holidify.com/images/cmsuploads/compressed/uk-mussoorie-camels-back-road-01_20241205154031.jpg', alt: 'Camel rock on Camel’s Back Road' },
      { src: 'https://i0.wp.com/stampedmoments.com/wp-content/uploads/2025/07/landour-street.jpg?fit=1024%2C768&ssl=1', alt: 'A misty street in Landour' },
      { src: 'https://mussoorietourism.co.in/images/tourist-places/company-garden-mussoorie/company-garden-mussoorie-tourism-holidays-closed-on-timings.jpg', alt: 'Company Garden' }
    ],
    tips: [
      'Carry warm clothing even during summer evenings.',
      'Wear comfortable walking shoes — there’s a lot to explore on foot.',
      'Book hotels in advance during weekends and holidays.',
      'Start sightseeing early to avoid traffic congestion.',
      'Keep cash handy for local purchases.',
      'Respect local customs and environmental guidelines.',
      'Avoid peak hours around Mall Road and Kempty Falls.'
    ],
    nearbyDestinations: ['Landour', 'Dhanaulti', 'Dehradun', 'Kanatal', 'Chakrata', 'Tehri Lake', 'George Everest Peak', 'Surkanda Devi Temple', 'Rishikesh'],
    altitude: '~2,000 m above sea level',
    nearestAirport: 'Jolly Grant, Dehradun (~60 km)',
    idealDuration: '2 to 3 days',
    intro: [
      'Popularly known as the "Queen of the Hills", Mussoorie is one of India’s most iconic hill stations, nestled in the picturesque Garhwal Himalayas of Uttarakhand. Perched at around 2,000 metres above sea level, this charming mountain town offers breathtaking Himalayan views, colonial-era architecture, scenic walking trails, waterfalls, and a peaceful escape from city life.',
      'Located just a short drive from Dehradun, Mussoorie attracts honeymooners, families, solo travellers, photographers, and adventure enthusiasts all year round. Whether you want mist-covered mountains, vibrant cafés, nature walks, or stunning viewpoints, Mussoorie delivers an unforgettable Himalayan experience.'
    ],
    whyVisit: {
      text: 'Mussoorie perfectly blends natural beauty, colonial heritage, and modern tourism facilities — panoramic snow-capped peaks, lush green valleys, waterfalls, bustling markets, and charming cafés.',
      highlights: [
        'Spectacular Himalayan mountain views',
        'Famous Mall Road shopping and cafés',
        'Beautiful waterfalls and nature trails',
        'Colonial-era architecture and heritage sites',
        'Ropeway rides and scenic viewpoints',
        'A romantic getaway for couples',
        'Pleasant weather most of the year',
        'Easy access from Delhi and Dehradun'
      ]
    },
    topPlaces: [
      { name: 'Kempty Falls', description: 'One of Mussoorie’s most famous attractions, surrounded by scenic hills and lush greenery. About 15 km from town, it’s a favourite picnic spot for a refreshing mountain experience.', image: 'https://img.avianexperiences.com/attraction/68948e9d-be4b-4f88-8f61-e42de809c639' },
      { name: 'Gun Hill', description: 'The second-highest peak in Mussoorie, offering stunning panoramic views of the Garhwal Himalayas and Doon Valley. Reach the viewpoint via an exciting ropeway ride from Mall Road.', image: 'https://s7ap1.scene7.com/is/image/incredibleindia/gun-hill-top-mussourie-uttarakhand-1-attr-hero?qlt=82&ts=1727352381893' },
      { name: 'Lal Tibba', description: 'Located in Landour, Lal Tibba is the highest viewpoint in the region. On clear days you can see snow-covered Himalayan peaks through observation telescopes.', image: 'https://themanorhousehomestays.com/wp-content/uploads/2026/03/scscdw.png' },
      { name: 'Mall Road', description: 'The heart of Mussoorie — lined with cafés, restaurants, bakeries, and souvenir shops. Perfect for evening strolls, shopping, and soaking up the lively atmosphere.', image: 'https://img.avianexperiences.com/attractions/f7842913-c82c-4be2-b5d5-2841824f7d42' },
      { name: 'Camel’s Back Road', description: 'Named after a rock formation shaped like a camel’s hump, this peaceful 3 km walking road offers spectacular sunset views away from the crowds.', image: 'https://media.holidify.com/images/cmsuploads/compressed/uk-mussoorie-camels-back-road-01_20241205154031.jpg' },
      { name: 'Landour', description: 'A charming colonial cantonment just above Mussoorie, famous for its peaceful atmosphere, heritage buildings, scenic cafés, and old-world charm.', image: 'https://i0.wp.com/stampedmoments.com/wp-content/uploads/2025/07/landour-street.jpg?fit=1024%2C768&ssl=1' },
      { name: 'Company Garden', description: 'A beautifully maintained garden with colourful flowers, boating, and recreational activities — a popular spot for families.', image: 'https://mussoorietourism.co.in/images/tourist-places/company-garden-mussoorie/company-garden-mussoorie-tourism-holidays-closed-on-timings.jpg' }
    ],
    adventure: {
      text: 'Mussoorie offers plenty of outdoor activities for adventure lovers and nature enthusiasts, plus excellent nature walks and birdwatching in the surrounding hills.',
      activities: [
        'Ropeway ride to Gun Hill',
        'Trekking and hiking trails',
        'Ziplining and adventure activities',
        'Nature photography',
        'Mountain biking',
        'Camping experiences',
        'Horse riding',
        'Waterfall exploration'
      ]
    },
    food: {
      text: 'A visit to Mussoorie is incomplete without exploring its food culture. The cafés of Mussoorie and Landour are especially loved for their scenic views and cosy atmosphere.',
      dishes: ['Garhwali Thali', 'Kafuli', 'Aloo Ke Gutke', 'Chainsoo', 'Bal Mithai', 'Momos & Tibetan food', 'Fresh bakery products', 'Local mountain tea']
    },
    seasons: [
      { name: 'Summer', months: 'March to June', points: ['Pleasant weather', 'Ideal for sightseeing', 'Great for family vacations', 'Adventure activities in full swing'] },
      { name: 'Monsoon', months: 'July to September', points: ['Lush green landscapes', 'Beautiful cloud-covered mountains', 'Fewer crowds', 'Occasional road disruptions'] },
      { name: 'Winter', months: 'October to February', points: ['Cold temperatures', 'Chance of snowfall', 'Romantic atmosphere', 'Clear Himalayan views'] }
    ],
    faqs: [
      { q: 'Why is Mussoorie called the Queen of the Hills?', a: 'Mussoorie earned the title for its stunning mountain scenery, pleasant climate, colonial charm, and popularity as one of India’s most beautiful hill stations.' },
      { q: 'Is 2 days enough for Mussoorie?', a: 'Yes. A 2 to 3-day trip is enough to cover major attractions like Mall Road, Gun Hill, Kempty Falls, Landour, and Lal Tibba.' },
      { q: 'Does Mussoorie receive snowfall?', a: 'Yes. Light snowfall usually occurs in late December to February, though it varies from year to year.' },
      { q: 'Is Mussoorie suitable for family trips?', a: 'Absolutely. Mussoorie has family-friendly attractions, scenic viewpoints, gardens, waterfalls, and comfortable stays.' },
      { q: 'What is the nearest airport and railway station?', a: 'The nearest airport is Jolly Grant Airport in Dehradun, and Dehradun Railway Station (about 35 km away) is the nearest major railhead.' }
    ]
  },
  'kasol': {
    name: 'Kasol',
    slug: 'kasol',
    image: 'https://indotoursadventures.com/public/storage/blogs/165dec86f3683b83a19a09d0345dd8e2.jpg?w=800&h=600&fit=crop',
    cardPhotos: [
      ['Tosh', img('kasol', 'tosh')],
      ['Footbridge to Chalal', img('kasol', 'parvati-footbridge')],
      ['Kheerganga', img('kasol', 'kheerganga')],
      ['Manikaran Sahib', img('kasol', 'manikaran-sahib')],
    ],
    description: 'A riverside village in the Parvati Valley, Kasol is the base for some of Himachal’s best-loved treks — Kheerganga, Tosh and Malana — with pine forests, hot springs and a laid-back café culture.',
    location: 'Parvati Valley, Kullu district, Himachal Pradesh',
    bestTime: 'March to June, September to November',
    culture: {
      title: 'Backpacker Culture & Mountain Traditions',
      description: 'Kasol has long drawn backpackers from around the world — especially Israeli travellers, which is why it is nicknamed "Mini Israel". Around it, the villages of the Parvati Valley keep their traditional Himachali way of life, wooden houses and village deities.',
      highlights: [
        'Cafés serving Israeli and international food',
        'A relaxed backpacker and trekking community',
        'Traditional villages like Chalal, Tosh and Malana',
        'Manikaran Sahib — sacred to both Sikhs and Hindus',
        'Village deities and local temple fairs',
        'Wooden Kath-Kuni style houses'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Mountain, name: 'Trekking', description: 'Kheerganga, Tosh, Malana, Grahan and the Sar Pass trek, which starts from Kasol' },
        { icon: Waves, name: 'Riverside Life', description: 'Walk the Parvati riverbank to Chalal and stay in riverside camps and cottages' },
        { icon: Utensils, name: 'Café Culture', description: 'Shakshuka, falafel, momos, wood-fired bakes and riverside cafés' },
        { icon: Sunrise, name: 'Hot Springs', description: 'Soak in the natural hot springs at Manikaran and at the top of the Kheerganga trek' }
      ]
    },
    gallery: [
      { src: img('kasol', 'kasol-bridge'), alt: 'Bridge over the Parvati River at Kasol' },
      { src: img('kasol', 'manikaran'), alt: 'Manikaran and the Parvati River' },
      { src: img('kasol', 'kheerganga'), alt: 'Hot-spring pool at Kheerganga' },
      { src: img('kasol', 'tosh'), alt: 'Tosh village with snow peaks behind' },
      { src: img('kasol', 'malana'), alt: 'Malana village on the hillside' },
      { src: img('kasol', 'rudra-nag-waterfall'), alt: 'Rudra Nag waterfall on the Kheerganga trail' }
    ],
    tips: [
      'Carry enough cash — ATMs in Kasol are few and often run out on weekends.',
      'Cannabis (charas) is illegal in India and police checks are common in the Parvati Valley — stay well clear of it.',
      'Do not swim in the Parvati River; its ice-cold water and strong currents are dangerous.',
      'In Malana, follow the village rules — visitors must not touch houses, temples or villagers.',
      'Start the Kheerganga trek early in the day and check the current rules on camping at the top.',
      'Mobile network is patchy beyond Kasol and Manikaran.'
    ],
    nearbyDestinations: ['Chalal', 'Manikaran', 'Tosh', 'Malana', 'Kheerganga', 'Barshaini', 'Kullu', 'Manali'],
    altitude: '~1,580 m above sea level',
    nearestAirport: 'Bhuntar Airport (~31 km)',
    idealDuration: '2 to 4 days',
    intro: [
      'Kasol sits on the banks of the Parvati River in Himachal’s Kullu district, surrounded by pine forests and steep valley walls. What started as a quiet village has become one of the most popular backpacker stops in India, loved for its riverside cafés, slow pace and easy access to the treks of the upper Parvati Valley.',
      'Most travellers reach Kasol by overnight bus from Delhi to Bhuntar, followed by a scenic 31 km drive up the valley. From here, Manikaran is just 4 km away, and the road continues to Barshaini — the starting point for treks to Kheerganga and Tosh.'
    ],
    whyVisit: {
      text: 'Kasol is the easiest way into the Parvati Valley — a place to slow down by the river, then set off on some of the most rewarding short treks in the Himalayas.',
      highlights: [
        'Riverside stays among pine forests',
        'Gateway to the Kheerganga trek and its hot spring',
        'Easy walks to Chalal and Manikaran',
        'Café culture with international food',
        'Village walks to Tosh, Malana and Grahan',
        'Great for budget travellers and groups'
      ]
    },
    topPlaces: [
      { name: 'Kasol & the Parvati River', description: 'Walk the main market, then follow the river through the pine forest. The bridges over the Parvati are the best spots to take in the valley.', image: img('kasol', 'kasol-bridge') },
      { name: 'Chalal', description: 'A small village across the footbridge from Kasol, reached by a pleasant 30-minute riverside walk. Quieter than Kasol, with homestays and cafés.', image: img('kasol', 'parvati-footbridge') },
      { name: 'Manikaran Sahib', description: 'Just 4 km from Kasol, this gurudwara and the neighbouring Shiva temple are built around natural hot springs. The langar is cooked using the spring’s hot water.', image: img('kasol', 'manikaran-sahib') },
      { name: 'Kheerganga', description: 'A trek of about 12 km from Barshaini through forests and villages ends at a meadow with a natural hot-spring pool and views across the valley.', image: img('kasol', 'kheerganga') },
      { name: 'Tosh', description: 'One of the last villages in the valley, a short climb from Barshaini, with wooden houses and close views of snow-covered peaks.', image: img('kasol', 'tosh') },
      { name: 'Malana', description: 'An ancient, isolated village with its own village council and strict customs. Visitors may walk through but must not touch homes or temples.', image: img('kasol', 'malana') }
    ],
    adventure: {
      text: 'The Parvati Valley is a trekker’s valley — short village walks, multi-day high passes and everything in between.',
      activities: [
        'Trekking to Kheerganga',
        'Village walks to Chalal, Grahan and Tosh',
        'Riverside camping',
        'Day trip to Manikaran’s hot springs',
        'Nature photography',
        'Multi-day high-altitude treks'
      ],
      treks: ['Kheerganga Trek', 'Sar Pass Trek', 'Grahan Village Trek', 'Malana Trek', 'Pin Parvati Pass (expert)']
    },
    food: {
      text: 'Kasol’s cafés serve an unusually wide menu for a mountain village, from Israeli breakfasts to Tibetan and Himachali food.',
      dishes: ['Shakshuka', 'Falafel & hummus with pita', 'Momos', 'Thukpa', 'Himachali Siddu', 'Fresh river trout', 'Langar at Manikaran Sahib']
    },
    seasons: [
      { name: 'Summer', months: 'March to June', points: ['Pleasant days and cool nights', 'Best time for treks and camping', 'Busy season — book stays early'] },
      { name: 'Monsoon', months: 'July to August', points: ['Heavy rain and a swollen river', 'Landslides can block the valley road', 'Treks are slippery — not recommended'] },
      { name: 'Winter', months: 'November to February', points: ['Cold, with snow in upper villages like Tosh', 'Fewer travellers and lower prices', 'Many cafés and camps close'] }
    ],
    faqs: [
      { q: 'How do I reach Kasol?', a: 'Take an overnight bus from Delhi to Bhuntar (about 12–14 hours), then a local bus or taxi for the last 31 km. The nearest airport is Bhuntar.' },
      { q: 'How long is the Kheerganga trek?', a: 'About 12 km one way from Barshaini. Most people take 4 to 6 hours to walk up.' },
      { q: 'How many days do I need for Kasol?', a: 'Two to four days lets you explore Kasol, Chalal and Manikaran and do the Kheerganga trek.' },
      { q: 'Is Kasol safe for solo travellers?', a: 'Yes, it is popular with solo travellers. Use normal precautions, avoid trekking alone after dark and stay away from drugs, which are illegal.' },
      { q: 'Why is Kasol called Mini Israel?', a: 'Because of the large number of Israeli travellers who visit — many cafés and signboards here even use Hebrew.' }
    ]
  },
  'rishikesh': {
    name: 'Rishikesh',
    slug: 'rishikesh',
    image: 'https://s7ap1.scene7.com/is/image/incredibleindia/1-triveni-ghat-rishikesh-uttarakhand-2-city-hero?',
    cardPhotos: [
      ['Aarti at Triveni Ghat', img('rishikesh', 'triveni-ghat-aarti')],
      ['Laxman Jhula', img('rishikesh', 'laxman-jhula')],
      ['Beatles Ashram', img('rishikesh', 'beatles-ashram-hut')],
      ['Shivpuri', img('rishikesh', 'shivpuri')],
    ],
    description: 'The "Yoga Capital of the World", Rishikesh is a spiritual hub on the banks of the Ganga at the foothills of the Himalayas, known for yoga, the evening Ganga Aarti, white-water rafting and ancient temples.',
    location: 'Dehradun district, Uttarakhand',
    bestTime: 'September to November, February to May',
    culture: {
      title: 'Spiritual & Adventure Culture',
      description: 'Rishikesh is a unique blend of ancient spirituality and modern adventure tourism. It is a centre for yoga, meditation and Hindu philosophy, while also drawing rafters and adventure lovers from around the world.',
      highlights: [
        'Yoga schools, ashrams and meditation centres',
        'Evening Ganga Aarti at Triveni Ghat and Parmarth Niketan',
        'Ancient temples along the Ganga',
        'A vegetarian, alcohol-free town',
        'International Yoga Festival every March',
        'The Beatles’ 1968 stay at Maharishi Mahesh Yogi’s ashram'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Sunrise, name: 'Spiritual Experiences', description: 'Yoga classes, meditation, Ganga Aarti, temple visits, and ashram stays' },
        { icon: Waves, name: 'River Rafting', description: 'Rapids on the Ganga from Shivpuri, Marine Drive or Kaudiyala' },
        { icon: Mountain, name: 'Adventure Sports', description: 'Bungee jumping, giant swing, flying fox, kayaking and riverside camping' },
        { icon: Camera, name: 'Iconic Landmarks', description: 'Laxman Jhula, Ram Jhula, Triveni Ghat and the Beatles Ashram' }
      ]
    },
    gallery: [
      { src: img('rishikesh', 'laxman-jhula'), alt: 'Laxman Jhula and the Trayambakeshwar temple' },
      { src: img('rishikesh', 'ganga-ghats'), alt: 'Ghats along the Ganga at Laxman Jhula' },
      { src: img('rishikesh', 'triveni-ghat-aarti'), alt: 'Evening aarti at Triveni Ghat' },
      { src: img('rishikesh', 'ram-jhula'), alt: 'Ram Jhula across the Ganga' },
      { src: img('rishikesh', 'beatles-ashram'), alt: 'Beatles Ashram' },
      { src: img('rishikesh', 'rafting'), alt: 'River rafting on the Ganga' }
    ],
    tips: [
      'Alcohol and non-vegetarian food are banned within the city — eat at the many vegetarian cafés.',
      'Reach Triveni Ghat or Parmarth Niketan about 30 minutes early for a good spot at the evening aarti.',
      'Book rafting only with licensed operators; rafting is suspended during the monsoon (roughly July–August).',
      'The Ganga is fast and cold — swim only where it is permitted and safe.',
      'Dress modestly at temples, ghats and ashrams.',
      'Summer afternoons (May–June) get very hot — plan sightseeing for mornings and evenings.'
    ],
    nearbyDestinations: ['Haridwar', 'Shivpuri', 'Neelkanth Mahadev', 'Kunjapuri', 'Dehradun', 'Mussoorie', 'Devprayag'],
    altitude: '~370 m above sea level',
    nearestAirport: 'Jolly Grant, Dehradun (~20 km)',
    idealDuration: '2 to 3 days',
    intro: [
      'Rishikesh sits where the Ganga leaves the Himalayan foothills and enters the plains. For centuries it has been a place of pilgrimage and meditation, and today it is known worldwide as the Yoga Capital of the World, with hundreds of ashrams and yoga schools lining both banks of the river.',
      'It is just as famous for adventure. The rapids upstream of town make it India’s most popular white-water rafting destination, and the hills around it hold waterfalls, temples and viewpoints. Rishikesh is about 6 hours from Delhi by road and 25 km from Haridwar.'
    ],
    whyVisit: {
      text: 'Few places combine peace and thrill the way Rishikesh does — a sunrise yoga class, an afternoon on the rapids and an evening aarti by the river, all in one day.',
      highlights: [
        'Yoga and meditation with experienced teachers',
        'The moving evening Ganga Aarti',
        'Some of India’s best white-water rafting',
        'Riverside camping at Shivpuri',
        'The Beatles Ashram and its murals',
        'Easy weekend trip from Delhi'
      ]
    },
    topPlaces: [
      { name: 'Laxman Jhula', description: 'The iconic iron suspension bridge, built in 1929, with the 13-storey Trayambakeshwar temple beside it. The bridge has been closed to traffic since 2020 for safety reasons, but the riverside area is still the heart of Rishikesh.', image: img('rishikesh', 'laxman-jhula') },
      { name: 'Ram Jhula', description: 'A suspension bridge a little downstream that links the town to the ashrams of Swargashram, with great views of the river.', image: img('rishikesh', 'ram-jhula') },
      { name: 'Triveni Ghat', description: 'The busiest ghat in Rishikesh, where pilgrims bathe in the Ganga and a grand aarti with fire lamps is held every evening.', image: img('rishikesh', 'triveni-ghat-aarti') },
      { name: 'Beatles Ashram (Chaurasi Kutia)', description: 'The former ashram of Maharishi Mahesh Yogi, where the Beatles stayed in 1968. Its meditation huts and walls are now covered with murals. It lies within Rajaji National Park and has an entry fee.', image: img('rishikesh', 'beatles-ashram-hut') },
      { name: 'Shivpuri', description: 'About 16 km upstream, Shivpuri is the most popular starting point for rafting, with sandy beaches and riverside camps.', image: img('rishikesh', 'shivpuri') },
      { name: 'Kunjapuri Devi Temple', description: 'A hilltop temple about 25 km away, known for its sunrise views of the Garhwal Himalayas.' },
      { name: 'Neelkanth Mahadev Temple', description: 'An important Shiva temple in the forested hills about 30 km by road from Rishikesh, visited by huge crowds during the Shravan month.' },
      { name: 'Parmarth Niketan', description: 'One of the largest ashrams in Rishikesh, known for its sunset Ganga Aarti and as the host of the annual International Yoga Festival.' }
    ],
    adventure: {
      text: 'Rishikesh is India’s adventure-sports hub for river and air activities. The rafting season runs roughly from September to June.',
      activities: [
        'White-water rafting on the Ganga',
        'Bungee jumping from an 83 m platform at Mohan Chatti',
        'Giant swing and flying fox',
        'Kayaking',
        'Riverside camping',
        'Cliff jumping on rafting trips',
        'Waterfall hikes'
      ],
      treks: ['Neer Garh Waterfall', 'Patna Waterfall', 'Kunjapuri Sunrise Hike', 'Jhilmil Gufa']
    },
    food: {
      text: 'Rishikesh is a vegetarian town, but its cafés serve everything from simple Indian breakfasts to healthy, international menus.',
      dishes: ['Aloo puri & kachori', 'Lassi', 'Sattvic thali', 'Ayurvedic meals', 'Israeli & Italian café food', 'Fresh fruit bowls', 'Masala chai']
    },
    seasons: [
      { name: 'Spring & Summer', months: 'February to June', points: ['Rafting season in full swing', 'International Yoga Festival in March', 'May and June can touch 40°C'] },
      { name: 'Monsoon', months: 'July to August', points: ['Rafting suspended', 'Green hills and full waterfalls', 'Kanwar Yatra crowds in July–August'] },
      { name: 'Winter', months: 'September to January', points: ['Pleasant days, cold nights', 'Rafting reopens from September', 'Best time for yoga retreats'] }
    ],
    faqs: [
      { q: 'What is the best time to visit Rishikesh?', a: 'September to November and February to May are best — pleasant weather and the rafting season is open.' },
      { q: 'When is rafting closed in Rishikesh?', a: 'Rafting is usually suspended during the monsoon, roughly from July to August, when the river is too high.' },
      { q: 'Where can I watch the Ganga Aarti?', a: 'Every evening at Triveni Ghat and at Parmarth Niketan near Ram Jhula, around sunset.' },
      { q: 'How far is Rishikesh from Delhi?', a: 'About 240 km — roughly 5 to 6 hours by road. Trains run to Haridwar and Yog Nagari Rishikesh.' },
      { q: 'Is alcohol allowed in Rishikesh?', a: 'No. Alcohol and non-vegetarian food are banned within the city limits.' }
    ]
  },
  'dalhousie': {
    name: 'Dalhousie',
    slug: 'dalhousie',
    image: '/images/destinations/dalhousie.webp',
    cardPhotos: [
      ['Khajjiar', img('dalhousie', 'khajjiar')],
      ['Chamera Lake', img('dalhousie', 'chamera-lake')],
      ['St. John’s Church', img('dalhousie', 'st-johns-church')],
    ],
    description: 'A colonial-era hill station spread over five hills in Himachal’s Chamba district, Dalhousie is known for old churches, deodar forests, the meadow of Khajjiar and views of the Dhauladhar range.',
    location: 'Chamba district, Himachal Pradesh',
    bestTime: 'March to June, September to November',
    culture: {
      title: 'Colonial & Mountain Culture',
      description: 'Founded by the British in 1854 and named after Lord Dalhousie, the town still has its Victorian churches, old bungalows and Mall Road. Rabindranath Tagore and Subhash Chandra Bose both spent time here. Around it, Chamba’s Himachali and Gaddi traditions live on.',
      highlights: [
        'British-era churches and bungalows',
        'St. John’s Church, built in 1863',
        'Subhash Baoli, linked to Netaji’s 1937 stay',
        'Gaddi shepherd culture of the Chamba region',
        'Tibetan market and handicrafts',
        'Chamba rumals and local woollens'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Camera, name: 'Scenic Views', description: 'Khajjiar meadow, Dainkund Peak, Panchpula and Chamera Lake' },
        { icon: Mountain, name: 'Nature Walks', description: 'Deodar forest trails at Kalatop and the climb to Dainkund' },
        { icon: Utensils, name: 'Local Food', description: 'Chamba Madra, Chamba Chukh, Himachali Dham and Tibetan food' },
        { icon: Sunrise, name: 'Heritage Sites', description: 'St. John’s Church, St. Francis Church, Gandhi Chowk and Subhash Baoli' }
      ]
    },
    gallery: [
      { src: '/images/destinations/dalhousie.webp', alt: 'Colonial-era church and bell tower in Dalhousie' },
      { src: img('dalhousie', 'khajjiar'), alt: 'Khajjiar meadow and lake' },
      { src: img('dalhousie', 'dainkund'), alt: 'View from Dainkund Peak' },
      { src: img('dalhousie', 'st-johns-church'), alt: 'St. John’s Church' },
      { src: img('dalhousie', 'kalatop'), alt: 'Kalatop Wildlife Sanctuary' },
      { src: img('dalhousie', 'chamera-lake'), alt: 'Chamera Lake with the Pir Panjal behind' }
    ],
    tips: [
      'Dalhousie is a walking town — wear good shoes for the steep roads.',
      'Carry warm layers; evenings are cool even in summer and it snows in winter.',
      'Combine Khajjiar, Kalatop and Dainkund in one full-day trip.',
      'Pathankot is the nearest railway station — taxis and buses run up to Dalhousie.',
      'Roads can be blocked by snow from December to February; check before driving.'
    ],
    nearbyDestinations: ['Khajjiar', 'Kalatop', 'Dainkund Peak', 'Chamba', 'Chamera Lake', 'Dharamshala', 'McLeod Ganj'],
    altitude: '~1,970 m above sea level',
    nearestAirport: 'Pathankot (~75 km) or Kangra–Gaggal (~120 km)',
    idealDuration: '2 to 3 days',
    intro: [
      'Dalhousie was built by the British in the 1850s as a summer retreat and spreads across five hills at the western end of the Dhauladhar range. Its quiet roads, deodar forests and old stone churches make it one of the most peaceful hill stations in Himachal Pradesh.',
      'The town is a good base for some of the region’s most beautiful places — the meadow of Khajjiar, Kalatop forest, the viewpoint of Dainkund Peak and the old town of Chamba. Pathankot, about 80 km away, is the nearest railhead.'
    ],
    whyVisit: {
      text: 'Dalhousie is for travellers who want mountains without the crowds — slow walks, colonial charm and some of the greenest meadows in the Himalayas.',
      highlights: [
        'Khajjiar, one of India’s most beautiful meadows',
        'Wide views from Dainkund Peak',
        'Colonial churches and heritage walks',
        'Deodar forests of Kalatop',
        'Snowfall in winter',
        'Quieter than Shimla or Manali'
      ]
    },
    topPlaces: [
      { name: 'Khajjiar', description: 'About 22 km away, this saucer-shaped meadow with a small lake is ringed by deodar forest. Horse riding and zorbing are popular here.', image: img('dalhousie', 'khajjiar') },
      { name: 'Dainkund Peak', description: 'At about 2,755 m, the highest point near Dalhousie offers views across the Pir Panjal and Dhauladhar ranges. The Pohlani Mata temple sits near the top.', image: img('dalhousie', 'dainkund') },
      { name: 'St. John’s Church', description: 'Built in 1863 near Gandhi Chowk, it is the oldest church in Dalhousie, with stone walls and stained-glass windows.', image: img('dalhousie', 'st-johns-church') },
      { name: 'Kalatop Wildlife Sanctuary', description: 'Dense deodar and pine forest on the way to Khajjiar, with easy walking trails and a chance to spot Himalayan birds and wildlife.', image: img('dalhousie', 'kalatop') },
      { name: 'Chamera Lake', description: 'A reservoir on the Ravi River formed by the Chamera dam, with boating and wide valley views.', image: img('dalhousie', 'chamera-lake') },
      { name: 'Panchpula', description: 'A spot where five streams meet, with small waterfalls and the memorial of freedom fighter Sardar Ajit Singh.' },
      { name: 'Subhash Baoli', description: 'A natural spring in the forest where Netaji Subhash Chandra Bose spent time during his 1937 stay in Dalhousie.' }
    ],
    adventure: {
      text: 'Dalhousie is best explored on foot, with forest trails and gentle hikes all around.',
      activities: [
        'Hike to Dainkund Peak',
        'Forest walks in Kalatop',
        'Horse riding and zorbing at Khajjiar',
        'Boating at Chamera Lake',
        'Bird watching',
        'Snow walks in winter'
      ],
      treks: ['Dainkund Peak Hike', 'Kalatop–Khajjiar Trail', 'Bakrota Hills Walk']
    },
    food: {
      text: 'Chamba’s food is rich and distinct from the rest of Himachal — try it alongside the Tibetan food found around town.',
      dishes: ['Chamba Madra', 'Chamba Chukh (chilli sauce)', 'Himachali Dham', 'Babru', 'Momos & thukpa', 'Local honey and jams']
    },
    seasons: [
      { name: 'Summer', months: 'March to June', points: ['Pleasant weather', 'Best for sightseeing and Khajjiar', 'Peak season — book ahead'] },
      { name: 'Monsoon', months: 'July to August', points: ['Heavy rain and mist', 'Very green forests', 'Occasional landslides'] },
      { name: 'Winter', months: 'November to February', points: ['Cold with snowfall from December', 'Snow-covered Khajjiar and Dainkund', 'Some roads may close'] }
    ],
    faqs: [
      { q: 'How far is Khajjiar from Dalhousie?', a: 'About 22 km, or around an hour by road through the Kalatop forest.' },
      { q: 'Does Dalhousie get snowfall?', a: 'Yes. Snow usually falls between December and February.' },
      { q: 'How do I reach Dalhousie?', a: 'Pathankot is the nearest railway station (about 80 km) and has an airport. Kangra–Gaggal airport is about 120 km away.' },
      { q: 'How many days are enough for Dalhousie?', a: 'Two to three days covers the town, Khajjiar, Kalatop and Dainkund.' }
    ]
  },
  'spiti': {
    name: 'Spiti',
    slug: 'spiti',
    image: 'https://4cornersoftheworld.blog/wp-content/uploads/2020/08/920d8-1512812465_maxresdefault.jpg.jpg?w=800&h=600&fit=crop',
    cardPhotos: [
      ['Key Monastery', img('spiti', 'key-monastery')],
      ['Chandratal Lake', img('spiti', 'chandratal')],
      ['Langza', img('spiti', 'langza')],
      ['Kunzum Pass', img('spiti', 'kunzum-pass')],
    ],
    description: 'A high-altitude cold desert in Himachal Pradesh, Spiti Valley is known for its thousand-year-old Buddhist monasteries, villages above 4,000 m, Chandratal Lake and some of the clearest night skies in India.',
    location: 'Lahaul & Spiti district, Himachal Pradesh',
    bestTime: 'May to October',
    culture: {
      title: 'Tibetan Buddhist Culture',
      description: 'Spiti shares its culture with Tibet — its monasteries, prayer flags, festivals and whitewashed mud-brick homes have been preserved for centuries. Tabo Monastery, founded in 996 CE, is one of the oldest continuously working Buddhist monasteries in the Himalayas.',
      highlights: [
        'Ancient gompas at Key, Tabo, Dhankar and Komic',
        'Murals and statues over 1,000 years old',
        'Prayer wheels, chortens and prayer flags',
        'Monastery festivals with masked Cham dances',
        'Traditional mud-brick village homes',
        'Homestays with Spitian families'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Sunrise, name: 'Monastery Visits', description: 'Key, Tabo, Dhankar and Komic monasteries' },
        { icon: Camera, name: 'Stunning Landscapes', description: 'Chandratal Lake, Pin Valley, Kunzum Pass and the fossil village of Langza' },
        { icon: Mountain, name: 'High Villages', description: 'Kibber, Hikkim, Komic and Langza — all above 4,000 m' },
        { icon: Star, name: 'Stargazing', description: 'Clear, dry skies make Spiti one of the best places in India to see the Milky Way' }
      ]
    },
    gallery: [
      { src: img('spiti', 'key-monastery'), alt: 'Key Monastery above the Spiti River' },
      { src: img('spiti', 'chandratal'), alt: 'Chandratal Lake' },
      { src: img('spiti', 'dhankar'), alt: 'Dhankar Monastery on its cliff' },
      { src: img('spiti', 'tabo'), alt: 'Mud stupas at Tabo Monastery' },
      { src: img('spiti', 'langza'), alt: 'Buddha statue at Langza' },
      { src: img('spiti', 'kibber'), alt: 'Kibber village' }
    ],
    tips: [
      'Acclimatise slowly — spend a night at a lower altitude before Kaza and drink plenty of water.',
      'Indian citizens need no permit. Foreign nationals need an Inner Line Permit for the Kinnaur–Spiti stretch near the border.',
      'Mobile networks are limited — BSNL and Jio work best — and ATMs are few, so carry enough cash.',
      'Fill fuel in Kaza; there are very few petrol pumps in the valley.',
      'The Manali–Kaza road over Kunzum Pass is usually open only from about June to October.',
      'Carry sunscreen, sunglasses and warm layers — the sun is harsh and nights are cold even in summer.'
    ],
    nearbyDestinations: ['Kaza', 'Key', 'Kibber', 'Langza', 'Hikkim', 'Komic', 'Chandratal', 'Pin Valley', 'Manali'],
    altitude: 'Kaza ~3,800 m; villages up to ~4,500 m',
    nearestAirport: 'Bhuntar (~250 km to Kaza via Manali)',
    idealDuration: '7 to 10 days',
    intro: [
      'Spiti means "the middle land" — the land between Tibet and India. Its valley is a high-altitude cold desert of bare mountains, river plains and tiny villages, cut off by snow for much of the year. Kaza, at about 3,800 m, is its main town.',
      'There are two routes in: from Manali over the Atal Tunnel and Kunzum Pass (open roughly June to October), or from Shimla through Kinnaur, which stays open for most of the year. Doing a full circuit — in through one route, out through the other — is the classic Spiti road trip.'
    ],
    whyVisit: {
      text: 'Spiti feels like another world — ancient monasteries perched on cliffs, villages under endless skies and some of the most dramatic mountain roads in India.',
      highlights: [
        'Thousand-year-old monasteries',
        'Chandratal, the "Moon Lake"',
        'One of the world’s highest post offices at Hikkim',
        'Fossil hunting in Langza',
        'Snow leopard country around Kibber',
        'Unforgettable stargazing'
      ]
    },
    topPlaces: [
      { name: 'Key Monastery', description: 'The largest monastery in Spiti, about 12 km from Kaza, perched on a hill above the river at around 4,160 m. Its stacked white buildings are the valley’s most famous sight.', image: img('spiti', 'key-monastery') },
      { name: 'Chandratal Lake', description: 'A crescent-shaped lake at about 4,300 m, near Kunzum Pass, whose colour changes through the day. Camps are set up a short walk away from the lake.', image: img('spiti', 'chandratal') },
      { name: 'Dhankar Monastery', description: 'Built on a crumbling cliff above the meeting of the Spiti and Pin rivers. Dhankar was once the capital of Spiti, and a short hike leads to Dhankar Lake.', image: img('spiti', 'dhankar') },
      { name: 'Tabo Monastery', description: 'Founded in 996 CE, Tabo’s mud-walled halls hold some of the finest early Buddhist murals in the Himalayas.', image: img('spiti', 'tabo') },
      { name: 'Langza', description: 'A village at over 4,300 m, known for its large Buddha statue and for marine fossils found in the surrounding hills.', image: img('spiti', 'langza') },
      { name: 'Hikkim', description: 'Home to one of the highest post offices in the world, at about 4,400 m — send a postcard home from here.', image: img('spiti', 'hikkim') },
      { name: 'Kibber', description: 'One of the highest villages in the region connected by road, and the base for winter snow-leopard tracking tours.', image: img('spiti', 'kibber') },
      { name: 'Pin Valley', description: 'A national park known for snow leopards and Himalayan ibex. The village of Mudh sits at the end of the road.', image: img('spiti', 'pin-valley') },
      { name: 'Kunzum Pass', description: 'The 4,590 m pass between Lahaul and Spiti, marked by chortens and prayer flags around the Kunzum Mata temple.', image: img('spiti', 'kunzum-pass') }
    ],
    adventure: {
      text: 'Spiti is a destination for road-trippers, trekkers and anyone who loves wild, empty landscapes.',
      activities: [
        'The Spiti circuit road trip',
        'Monastery and village hikes',
        'Camping near Chandratal',
        'Snow-leopard tracking in winter (from Kibber)',
        'Fossil hunting at Langza',
        'Stargazing and night photography'
      ],
      treks: ['Pin Parvati Pass', 'Pin Bhaba Pass', 'Kanamo Peak', 'Dhankar Lake Hike']
    },
    food: {
      text: 'Spitian food is simple and warming, made for the cold — try it in homestays for the real taste.',
      dishes: ['Thukpa', 'Momos', 'Tingmo', 'Butter tea', 'Tsampa (roasted barley)', 'Sea buckthorn juice', 'Chhang (barley beer)']
    },
    seasons: [
      { name: 'Summer', months: 'May to June', points: ['Shimla route open; Manali route opens around June', 'Snow still on the high passes', 'Cold nights'] },
      { name: 'Monsoon', months: 'July to September', points: ['Spiti is in a rain shadow — dry and clear', 'Best time for the full circuit', 'Landslides possible on the Manali and Kinnaur roads'] },
      { name: 'Winter', months: 'November to April', points: ['Manali route closed; reach via Shimla–Kinnaur', 'Temperatures can drop to −20°C or below', 'Snow-leopard season'] }
    ],
    faqs: [
      { q: 'Do I need a permit for Spiti?', a: 'Indian citizens do not. Foreign nationals need an Inner Line Permit for the restricted stretch between Kinnaur and Spiti, available in Shimla, Rekong Peo or Kaza.' },
      { q: 'Which route is better — Manali or Shimla?', a: 'The Shimla route is gentler on acclimatisation and open most of the year. The Manali route is shorter and passes Chandratal, but is only open from about June to October.' },
      { q: 'How many days do I need for Spiti?', a: 'Seven to ten days for a full circuit with time to acclimatise.' },
      { q: 'Is altitude sickness a risk in Spiti?', a: 'Yes. Ascend gradually, rest on the first day, stay hydrated and descend if symptoms get worse.' }
    ]
  },
  'solang': {
    name: 'Solang Valley',
    slug: 'solang',
    image: img('solang', 'solang-snow'),
    cardPhotos: [
      ['Solang in winter', img('solang', 'solang-snow')],
      ['Solang slopes', img('solang', 'paragliding')],
      ['Snow at Solang', img('solang', 'ropeway')],
    ],
    description: 'Just 14 km from Manali, Solang Valley is the adventure playground of the Kullu region — paragliding and ropeway rides in summer, skiing and snow play in winter, with the Atal Tunnel a short drive beyond.',
    location: 'Near Manali, Kullu district, Himachal Pradesh',
    bestTime: 'December to February (snow), April to June',
    culture: {
      title: 'Mountain Village Life',
      description: 'Solang takes its name from the small village of Solang, at the head of the valley where the Beas River begins its journey. The surrounding villages still live by farming and herding, and their temples — like Anjani Mahadev — are important local pilgrim sites.',
      highlights: [
        'Traditional Himachali villages',
        'Anjani Mahadev temple and its winter ice lingam',
        'Gaddi shepherds and their flocks in summer',
        'Woollen shawls and caps from local weavers',
        'Ski training by the national mountaineering institute',
        'Close to Old Manali’s café culture'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Mountain, name: 'Paragliding', description: 'Short tandem flights over the valley with licensed pilots' },
        { icon: Snowflake, name: 'Snow Sports', description: 'Skiing, snowboarding, snow tubing and snow scooters in winter' },
        { icon: Camera, name: 'Ropeway', description: 'A cable-car ride up the mountainside for wide views of the valley' },
        { icon: Sunrise, name: 'Atal Tunnel', description: 'Drive through the 9 km tunnel to Sissu and the Lahaul valley' }
      ]
    },
    gallery: [
      { src: img('solang', 'paragliding'), alt: 'Paragliders at Solang Valley' },
      { src: img('solang', 'ropeway'), alt: 'Solang Valley ropeway in winter' },
      { src: img('solang', 'winter-paragliding'), alt: 'Paragliding over snowy Solang' },
      { src: img('solang', 'solang-snow'), alt: 'Solang Valley under snow' },
      { src: img('solang', 'atal-tunnel'), alt: 'Approach road to the Atal Tunnel' },
      { src: img('solang', 'beas-kund'), alt: 'Beas Kund, source of the Beas River' }
    ],
    tips: [
      'Start early — traffic at Palchan and the Solang turn-off builds up by mid-morning in peak season.',
      'Book activities at the official counters and agree on prices before you start.',
      'Rent snow boots and suits in Manali or at Solang before playing in the snow.',
      'Paragliding usually pauses during the monsoon and in bad weather.',
      'After heavy snow, private cars may not be allowed beyond a point — use local taxis.'
    ],
    nearbyDestinations: ['Manali', 'Atal Tunnel', 'Sissu', 'Anjani Mahadev', 'Beas Kund', 'Rohtang Pass', 'Old Manali'],
    altitude: '~2,500 m above sea level',
    nearestAirport: 'Bhuntar Airport (~65 km)',
    idealDuration: 'A full day from Manali',
    intro: [
      'Solang Valley lies about 14 km north-west of Manali, a wide meadow at the foot of snow-capped peaks and glaciers. It is the place most Manali trips include for adventure — in summer the slopes fill with paragliders, and in winter they turn into the region’s main ski and snow-play area.',
      'Beyond Solang, the road climbs to Dhundi and the south portal of the Atal Tunnel, which runs about 9 km under the Pir Panjal range to Sissu in Lahaul — so Solang and the tunnel are easy to combine in one day.'
    ],
    whyVisit: {
      text: 'If you want snow or adventure on a Manali trip, Solang is where you’ll find it — all within an hour of town.',
      highlights: [
        'Tandem paragliding',
        'Skiing and snowboarding in winter',
        'Ropeway with valley views',
        'Snow play for families',
        'Easy access to the Atal Tunnel',
        'Gateway to the Beas Kund trek'
      ]
    },
    topPlaces: [
      { name: 'Solang Slopes', description: 'The main meadow where paragliding, zorbing and ATV rides run in summer, and where skiing and snow tubing take over in winter.', image: img('solang', 'paragliding') },
      { name: 'Solang Ropeway', description: 'A cable car from the valley floor up the mountainside — one of the best ways to see the valley from above, especially in snow.', image: img('solang', 'ropeway') },
      { name: 'Atal Tunnel', description: 'Opened in 2020, the 9.02 km Atal Tunnel is the longest highway tunnel in the world above 10,000 ft. Its south portal is a short drive beyond Solang.', image: img('solang', 'atal-tunnel') },
      { name: 'Beas Kund', description: 'A glacial lake at about 3,700 m, believed to be the source of the Beas River, reached by a popular 2–3 day trek from Solang.', image: img('solang', 'beas-kund') },
      { name: 'Anjani Mahadev', description: 'A temple and waterfall near Solang where a natural ice lingam forms in winter, reached by a short walk or pony ride.' },
      { name: 'Sissu', description: 'A village with a waterfall in the Lahaul valley, just across the Atal Tunnel — a popular extension of the Solang day trip.' }
    ],
    adventure: {
      text: 'Solang is all about adventure, with something new in every season.',
      activities: [
        'Tandem paragliding',
        'Skiing and snowboarding',
        'Snow tubing and snow scooters',
        'Ropeway ride',
        'Zorbing',
        'ATV rides',
        'Horse riding'
      ],
      treks: ['Beas Kund Trek', 'Anjani Mahadev Walk', 'Friendship Peak (expedition)']
    },
    food: {
      text: 'Food at Solang is simple — roadside stalls and small cafés. For a proper meal, head back to Manali or Old Manali.',
      dishes: ['Maggi', 'Momos', 'Roasted corn', 'Hot chai', 'Rajma chawal', 'Himachali Siddu (in Manali)']
    },
    seasons: [
      { name: 'Summer', months: 'April to June', points: ['Paragliding season', 'Green meadows and cool weather', 'Busy with Manali tourists'] },
      { name: 'Monsoon', months: 'July to September', points: ['Rain and mist', 'Paragliding usually suspended', 'Landslide risk on roads'] },
      { name: 'Winter', months: 'December to February', points: ['Snow-covered slopes', 'Skiing and snow-play season', 'Roads may close after heavy snowfall'] }
    ],
    faqs: [
      { q: 'How far is Solang Valley from Manali?', a: 'About 14 km — around 30 to 45 minutes by road, longer in peak-season traffic.' },
      { q: 'When will I find snow in Solang?', a: 'Usually from December to February, sometimes into March.' },
      { q: 'Can I visit the Atal Tunnel from Solang?', a: 'Yes. The tunnel’s south portal is a short drive beyond Solang, and most visitors combine both in one day.' },
      { q: 'Is Solang good for families?', a: 'Yes — snow play, the ropeway and short rides make it fun for all ages.' }
    ]
  },
  'landour': {
    name: 'Landour',
    slug: 'landour',
    image: img('landour', 'lal-tibba'),
    cardPhotos: [
      ['St. Paul’s Church', img('landour', 'st-pauls-church')],
      ['Char Dukan in the snow', img('landour', 'char-dukan')],
      ['Lal Tibba', img('landour', 'lal-tibba')],
    ],
    description: 'A quiet colonial cantonment just above Mussoorie, Landour is known for its deodar forests, old churches, Char Dukan cafés and Himalayan views from Lal Tibba.',
    location: 'Above Mussoorie, Dehradun district, Uttarakhand',
    bestTime: 'March to June, September to December',
    culture: {
      title: 'Colonial Heritage & Literary Charm',
      description: 'Landour was set up in 1827 as a sanatorium for British soldiers, and much of it is still a cantonment, which keeps it quiet and green. It is home to author Ruskin Bond, the historic Landour Language School and Woodstock School.',
      highlights: [
        'St. Paul’s Church, built in 1840',
        'Kellogg Memorial Church, home of the Landour Language School',
        'Old British cemetery and bungalows',
        'The home of author Ruskin Bond',
        'Bakeries and old general stores of Sisters’ Bazaar',
        'Walking trails through deodar forest'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Camera, name: 'Lal Tibba', description: 'The highest point of the area, with telescope views of the Himalayan peaks' },
        { icon: Mountain, name: 'The Chukkar Walk', description: 'A peaceful loop walk around the top of Landour hill' },
        { icon: Utensils, name: 'Char Dukan', description: 'Pancakes, bun-omelettes and ginger-lemon-honey tea at the four old shops' },
        { icon: Sunrise, name: 'Heritage Churches', description: 'St. Paul’s Church and the Kellogg Memorial Church' }
      ]
    },
    gallery: [
      { src: img('landour', 'lal-tibba'), alt: 'Himalayan view from Lal Tibba' },
      { src: img('landour', 'st-pauls-church'), alt: 'St. Paul’s Church, Landour' },
      { src: img('landour', 'kellogg-church'), alt: 'Kellogg Memorial Church' },
      { src: img('landour', 'char-dukan'), alt: 'Snow above Char Dukan' },
      { src: img('landour', 'mussoorie-from-landour'), alt: 'Mussoorie seen from Landour' }
    ],
    tips: [
      'Parking is very limited and roads are narrow — walk up from Mussoorie or take a local taxi.',
      'Landour is largely a cantonment area; respect signboards and keep noise down.',
      'Visit Lal Tibba early in the morning for the clearest mountain views.',
      'Carry a jacket — it is a few degrees colder than Mussoorie.',
      'Shops and cafés close early in the evening.'
    ],
    nearbyDestinations: ['Mussoorie', 'Dhanaulti', 'George Everest Peak', 'Kempty Falls', 'Dehradun', 'Kanatal'],
    altitude: '~2,270 m above sea level',
    nearestAirport: 'Jolly Grant, Dehradun (~65 km)',
    idealDuration: '1 to 2 days',
    intro: [
      'Landour sits on the hill above Mussoorie, a few hundred metres higher and a world away from the crowds of Mall Road. Founded by the British in 1827 as a place for soldiers to recover, it has kept its quiet roads, old cottages and deodar forests.',
      'Most visitors walk or drive up from Mussoorie’s Picture Palace end. A day here usually means a walk around the Chukkar, a stop at Char Dukan, the view from Lal Tibba, and coffee at one of the small cafés and bakeries.'
    ],
    whyVisit: {
      text: 'Landour is the calm, slow side of Mussoorie — perfect for walks, cafés, old churches and mountain views.',
      highlights: [
        'Peaceful walks under deodar trees',
        'Himalayan views from Lal Tibba',
        'Char Dukan’s famous breakfasts',
        'Colonial churches and cottages',
        'Cosy bakeries and cafés',
        'Easy add-on to a Mussoorie trip'
      ]
    },
    topPlaces: [
      { name: 'Lal Tibba', description: 'The highest viewpoint in the Mussoorie area. On clear days, telescopes here show peaks like Bandarpunch and the Kedarnath range.', image: img('landour', 'lal-tibba') },
      { name: 'Char Dukan', description: '"Four shops" — a cluster of small cafés near St. Paul’s Church that has served travellers and students for decades.', image: img('landour', 'char-dukan') },
      { name: 'St. Paul’s Church', description: 'Built in 1840, this pale-yellow church sits right next to Char Dukan and is one of the oldest in the area.', image: img('landour', 'st-pauls-church') },
      { name: 'Kellogg Memorial Church', description: 'A stone church built in 1903, now home to the Landour Language School, where Hindi has been taught to visitors for generations.', image: img('landour', 'kellogg-church') },
      { name: 'Sisters’ Bazaar', description: 'A tiny bazaar known for its old-fashioned general stores selling home-made cheese, jams and peanut butter.' },
      { name: 'Landour Cemetery', description: 'A quiet British-era cemetery on the hillside with old gravestones dating back to the 1800s.' }
    ],
    adventure: {
      text: 'Landour is best explored at walking pace — the hill is laced with quiet roads and forest paths.',
      activities: [
        'The Chukkar loop walk',
        'Sunrise at Lal Tibba',
        'Heritage church walks',
        'Bird watching in the deodar forest',
        'Photography',
        'Café hopping'
      ],
      treks: ['Landour Chukkar', 'Lal Tibba to Sisters’ Bazaar', 'Mussoorie to Landour Walk']
    },
    food: {
      text: 'For a small place, Landour has a big food reputation — its bakeries and cafés are part of the experience.',
      dishes: ['Pancakes & waffles at Char Dukan', 'Bun-omelette', 'Ginger-lemon-honey tea', 'Home-made cheese & jams', 'Fresh bakery bread', 'Maggi']
    },
    seasons: [
      { name: 'Summer', months: 'March to June', points: ['Pleasant days, cool evenings', 'Clear morning views', 'Busy on weekends'] },
      { name: 'Monsoon', months: 'July to August', points: ['Mist and heavy rain', 'Moody, green forests', 'Views often hidden by clouds'] },
      { name: 'Winter', months: 'September to February', points: ['Clearest Himalayan views (Oct–Dec)', 'Chance of snow in Jan–Feb', 'Cold nights'] }
    ],
    faqs: [
      { q: 'How far is Landour from Mussoorie?', a: 'Landour starts just above Mussoorie — about 2 to 3 km from Mall Road, a 30–45 minute uphill walk.' },
      { q: 'Can I see the Himalayas from Landour?', a: 'Yes. On clear days, especially from October to December, Lal Tibba has views of the snow-covered peaks.' },
      { q: 'Is Landour worth visiting?', a: 'Yes, if you enjoy quiet walks, heritage and cafés. It is much calmer than Mussoorie.' }
    ]
  },
  'dehradun': {
    name: 'Dehradun',
    slug: 'dehradun',
    image: img('dehradun', 'fri'),
    cardPhotos: [
      ['Forest Research Institute', img('dehradun', 'fri')],
      ['Robber’s Cave', img('dehradun', 'robbers-cave')],
      ['Mindrolling Monastery', img('dehradun', 'mindrolling')],
    ],
    description: 'Uttarakhand’s capital in the Doon Valley, Dehradun is the gateway to Mussoorie and Rishikesh, with colonial landmarks like the Forest Research Institute, river caves, sulphur springs and Buddhist monasteries.',
    location: 'Doon Valley, Uttarakhand',
    bestTime: 'October to March',
    culture: {
      title: 'A Valley of Schools, Forests & Temples',
      description: 'Dehradun has long been home to famous institutions — the Forest Research Institute, the Indian Military Academy and boarding schools like The Doon School. It is also a mix of Garhwali, Punjabi and Tibetan communities, with temples, gurudwaras and monasteries across the city.',
      highlights: [
        'Forest Research Institute, founded in 1906',
        'Indian Military Academy',
        'Tibetan Buddhist monasteries in Clement Town',
        'Garhwali food and festivals',
        'Old bakeries and Paltan Bazaar',
        'Famous basmati rice of the Doon Valley'
      ]
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Camera, name: 'Heritage', description: 'Forest Research Institute, the Clock Tower and Paltan Bazaar' },
        { icon: Waves, name: 'Caves & Springs', description: 'Robber’s Cave, Sahastradhara and Tapkeshwar Temple' },
        { icon: Sunrise, name: 'Monasteries', description: 'Mindrolling Monastery and its Great Stupa' },
        { icon: Mountain, name: 'Day Trips', description: 'Mussoorie, Rishikesh and Haridwar are all within easy reach' }
      ]
    },
    gallery: [
      { src: img('dehradun', 'fri-2'), alt: 'Forest Research Institute' },
      { src: img('dehradun', 'robbers-cave'), alt: 'Robber’s Cave (Guchhupani)' },
      { src: img('dehradun', 'mindrolling'), alt: 'Great Stupa at Mindrolling Monastery' },
      { src: img('dehradun', 'tapkeshwar'), alt: 'Shiva lingam inside Tapkeshwar Temple' },
      { src: img('dehradun', 'clock-tower'), alt: 'Clock Tower, Dehradun' },
      { src: 'https://s7ap1.scene7.com/is/image/incredibleindia/asan-barrage-dehradun-uttarakhand-1-attr-hero?qlt=82&ts=1742157310603', alt: 'Asan Barrage' }
    ],
    tips: [
      'The Forest Research Institute charges a small entry fee and is closed on some holidays — check timings before you go.',
      'Wear shoes you don’t mind getting wet at Robber’s Cave; you walk through the stream.',
      'City traffic is heavy at peak hours — plan Mussoorie trips early in the morning.',
      'Jolly Grant Airport is on the Rishikesh side of the city, about 25 km from the centre.',
      'Winter mornings can be foggy — allow extra time for travel.'
    ],
    nearbyDestinations: ['Mussoorie', 'Landour', 'Rishikesh', 'Haridwar', 'Dhanaulti', 'Chakrata'],
    altitude: '~640 m above sea level',
    nearestAirport: 'Jolly Grant Airport (~25 km)',
    idealDuration: '2 to 3 days',
    intro: [
      'Dehradun lies in the Doon Valley between the Shivalik hills and the lower Himalayas, with the Ganga to its east and the Yamuna to its west. It is the capital of Uttarakhand and the gateway to Mussoorie, about 35 km up the hill.',
      'The city is known for its grand colonial-era institutions, its mild climate, its bakeries and its many easy day trips — river caves, sulphur springs, temples, monasteries, and the hill stations and pilgrim towns all around it.'
    ],
    whyVisit: {
      text: 'Dehradun is more than a stopover — give it a day or two for its heritage, caves and monasteries before heading into the hills.',
      highlights: [
        'The grand Forest Research Institute campus',
        'Walking through Robber’s Cave',
        'Sulphur springs at Sahastradhara',
        'Mindrolling Monastery’s Great Stupa',
        'Bird watching at Asan Barrage',
        'Gateway to Mussoorie and Rishikesh'
      ]
    },
    topPlaces: [
      { name: 'Forest Research Institute', description: 'Founded in 1906, the FRI’s red-brick main building, finished in 1929, is one of the most impressive colonial buildings in India, with forestry museums open to visitors.', image: img('dehradun', 'fri-2') },
      { name: 'Robber’s Cave (Guchhupani)', description: 'A narrow limestone gorge about 8 km from the city where a stream flows through the cave — you walk through the water.', image: img('dehradun', 'robbers-cave') },
      { name: 'Mindrolling Monastery', description: 'One of the largest Tibetan Buddhist centres in India, in Clement Town, known for its towering Great Stupa and peaceful gardens.', image: img('dehradun', 'mindrolling') },
      { name: 'Tapkeshwar Temple', description: 'An ancient Shiva cave temple on the banks of a stream, where water drips naturally onto the lingam.', image: img('dehradun', 'tapkeshwar') },
      { name: 'Clock Tower & Paltan Bazaar', description: 'The Clock Tower marks the centre of the city, with Paltan Bazaar — Dehradun’s busiest market — running beside it.', image: img('dehradun', 'clock-tower') },
      { name: 'Sahastradhara', description: 'About 14 km from the city, these sulphur springs drip from limestone caves into a stream; the water is believed to have healing properties.' },
      { name: 'Asan Barrage', description: 'Part of the Asan Conservation Reserve, Uttarakhand’s first Ramsar wetland, where migratory birds gather in winter.', image: 'https://s7ap1.scene7.com/is/image/incredibleindia/asan-barrage-dehradun-uttarakhand-1-attr-hero?qlt=82&ts=1742157310603' }
    ],
    adventure: {
      text: 'The hills around Dehradun are full of short hikes, river walks and easy outdoor trips.',
      activities: [
        'Walking through Robber’s Cave',
        'Riverside picnics at Maldevta',
        'Bird watching at Asan Barrage',
        'Cycling in the cantonment areas',
        'Day hike to Shikhar Falls',
        'Weekend treks in the Garhwal hills'
      ],
      treks: ['Shikhar Falls', 'Nag Tibba Trek', 'Lachhiwala Nature Walk']
    },
    food: {
      text: 'Dehradun’s food scene mixes Garhwali home cooking, old bakeries and Tibetan food.',
      dishes: ['Bakery rusks & buns', 'Momos', 'Kafuli', 'Aloo ke gutke', 'Basmati rice dishes', 'Bun-tikki', 'Bal Mithai']
    },
    seasons: [
      { name: 'Summer', months: 'April to June', points: ['Warm to hot days', 'Good time to escape to Mussoorie', 'Lychee season in June'] },
      { name: 'Monsoon', months: 'July to September', points: ['Heavy rain', 'Very green valley', 'Roads to the hills can be disrupted'] },
      { name: 'Winter', months: 'October to March', points: ['Pleasant days, cold nights', 'Migratory birds at Asan', 'Best time for sightseeing'] }
    ],
    faqs: [
      { q: 'How far is Mussoorie from Dehradun?', a: 'About 35 km — around 1 to 1.5 hours by road.' },
      { q: 'What is Dehradun famous for?', a: 'The Forest Research Institute, the Indian Military Academy, its boarding schools, basmati rice and bakeries, and being the gateway to Mussoorie.' },
      { q: 'How many days do I need for Dehradun?', a: 'Two days covers the main sights; add more for day trips to Mussoorie or Rishikesh.' },
      { q: 'How do I reach Dehradun?', a: 'Jolly Grant Airport is about 25 km away, and Dehradun Railway Station has direct trains from Delhi.' }
    ]
  },
  'udaipur': {
    name: 'Udaipur',
    slug: 'udaipur',
    theme: 'udaipur',
    image: udaipur.cityPalace,
    cardPhotos: [
      ['City Palace', udaipur.cityPalace],
      ['Sunset on Lake Pichola', udaipur.sunset],
      ['Gangaur Ghat', udaipur.gangaur],
      ['Sajjangarh', udaipur.sajjangarh],
      ['Saheliyon ki Bari', udaipur.saheliyon],
    ],
    description: 'Udaipur is a lakeside city in Rajasthan with old palaces, ghats and rooftop cafés, easy to cover in 2 to 3 days on a budget from Delhi.',
    location: 'Mewar, southern Rajasthan',
    bestTime: 'October to March',
    idealDuration: '2 to 3 days',
    altitude: '~598 m',
    nearestAirport: 'Maharana Pratap Airport, Dabok (~20 km)',
    intro: [
      'Udaipur is a good choice if your group wants a short Rajasthan trip without spending too much. You can spend your days around old palaces, lakes, local markets and rooftop cafés. It works well for college friends, couples and small groups, especially if you book train tickets and shared rooms early.',
      'The old city is built around Lake Pichola, with City Palace, Jagdish Temple and the main ghats within walking distance. For a first visit, stay around Lal Ghat, Chandpole or Jagdish Chowk. You save on autos because most places are close together. Stay near Fateh Sagar only if you want a quieter base.',
    ],
    whyVisit: {
      text: 'You can cover Udaipur in three days without rushing. The old city is walkable, and most of the best views cost nothing.',
      highlights: [
        'A palace right on the lake',
        'Boat rides on Lake Pichola',
        'Rooftop cafés with lake views',
        'Shared rooms that fit a small budget',
        'Rajasthani food in the old city',
        'A folk dance show every evening',
        'Short trips into the Aravalli hills',
      ],
    },
    topPlaces: [
      { name: 'City Palace', image: udaipur.cityPalace, facts: '₹400, 9 AM to 9 PM, 2 to 3 hours', description: 'The main sight in Udaipur. The museum has royal rooms, courtyards, paintings and views over Lake Pichola. Reach at 9 AM, before the tour groups. The Crystal Gallery inside needs another ticket of about ₹500, and you can skip it on a budget.' },
      { name: 'Lake Pichola', image: udaipur.lakePalace, facts: 'Boat from ₹198, 30 to 60 minutes', description: 'See City Palace and the lakeside houses from the water. The city’s own boats leave from Doodh Talai and cost ₹198. The boats from the City Palace jetty go to Jag Mandir and cost ₹600, or ₹800 at sunset. Ask which one you are buying.' },
      { name: 'Jagdish Temple', image: udaipur.jagdish, facts: 'Free, closed from 1 to 5 PM, 20 to 30 minutes', description: 'A Hindu temple covered in stone carving, a few minutes’ walk from City Palace. Go early in the morning or for the evening aarti. It shuts in the afternoon, so do not leave it for after lunch.' },
      { name: 'Ambrai Ghat', image: udaipur.ambrai, facts: 'Free, 30 to 45 minutes', description: 'These steps face City Palace across the water. Come before sunset and wait until the palace lights come on. It is the best free view in the city. Keep the steps clear for people who live here.' },
      { name: 'Gangaur Ghat', image: udaipur.gangaur, facts: 'Free, 20 to 30 minutes', description: 'Old gateways and steps leading straight into the lake, next to Bagore ki Haveli. Local ceremonies and festivals still happen here. Early morning is the quietest time for photos.' },
      { name: 'Bagore ki Haveli', image: udaipur.bagore, facts: 'Museum ₹60, evening show ₹125', description: 'An old mansion with a small museum, open from 9:30 AM to 5:30 PM. The Dharohar folk dance show runs from 7 to 8 PM every day. The ticket counter opens at 4 PM. Buy early, because seats run out in season.' },
      { name: 'Fateh Sagar Lake', image: udaipur.fatehSagar, facts: 'Free to walk, 45 to 60 minutes', description: 'A relaxed evening away from the narrow old lanes. Walk along the lake road, eat something from the stalls and watch the sun go down behind the hills. Boats to Nehru Park cost extra.' },
      { name: 'Saheliyon ki Bari', image: udaipur.saheliyon, facts: 'About ₹10, 9 AM to 7 PM, 30 to 45 minutes', description: 'A garden built for the royal women, with fountains, marble elephants and a lotus pool. It is small, so join it with Fateh Sagar, which is close by. Check the ticket price on the board at the gate.' },
      { name: 'Sajjangarh (Monsoon Palace)', image: udaipur.sajjangarh, facts: '₹150, last entry 5:30 PM, 2 hours', description: 'A palace on a hill above the city, with wide views of the lakes and the Aravallis. Go in the late afternoon, but be at the gate by 5. Taking your own vehicle up costs ₹300 more for a car and ₹60 for a two-wheeler.' },
      { name: 'Badi Lake and Bahubali Hills', description: 'A quiet lake outside the city, with a viewpoint above it. The climb is short but rocky, so wear shoes with grip and stay away from the edge. Go early in the morning. Allow 2 hours with travel.' },
    ],
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Waves, name: 'By the lakes', description: 'Take a shared boat on Lake Pichola, sit at Gangaur Ghat and spend an evening at Fateh Sagar.' },
        { icon: Star, name: 'Shopping', description: 'Hathi Pol and Bada Bazaar for miniature paintings, leather bags and clothes. Compare prices before you buy.' },
        { icon: Camera, name: 'Evenings', description: 'Watch the Dharohar show, then walk through the old city when the palace is lit up.' },
        { icon: Mountain, name: 'Hills', description: 'Bahubali Hills early in the morning, or Sajjangarh before sunset for the view over the city.' },
      ],
    },
    adventure: {
      text: 'Most of these cost little or nothing. Pick one paid boat ride and keep the rest for walking.',
      activities: [
        'Eat a full Rajasthani thali',
        'Watch the sunset from Ambrai Ghat',
        'Take a shared boat ride',
        'Get lost in the old city lanes',
        'Buy a small miniature painting',
        'Have kachori and chai for breakfast',
        'Photograph City Palace at night',
        'Sit at a rooftop café by the lake',
      ],
    },
    dayTrips: [
      { name: 'Eklingji Temple', distance: '23 km, 1 hour', text: 'A practical half day, even on a 3 day trip. Check darshan timings first.' },
      { name: 'Nathdwara', distance: '47 km, 1 hr 15 min', text: 'Shrinathji Temple and Pichwai paintings. Good if your group wants a temple visit.' },
      { name: 'Ranakpur', distance: '90 km, 2 hr 15 min', text: 'A Jain temple known for its marble carving. Best joined with Kumbhalgarh in one long day.' },
      { name: 'Kumbhalgarh Fort', distance: '97 km, 2 hr 30 min', text: 'A hill fort with very long walls. Needs a full day, so add a fourth day for it.' },
      { name: 'Chittorgarh Fort', distance: '119 km, 3 hours', text: 'Huge, with many monuments. Worth its own day, not a squeeze into three.' },
    ],
    food: {
      text: 'You do not need a lake view at every meal. Small thali places in the old city are filling and cost much less than the rooftops.',
      dishes: ['Dal baati churma', 'Gatte ki sabzi', 'Pyaaz kachori', 'Mirchi vada', 'Laal maas', 'Ghewar', 'Mawa kachori', 'Rajasthani thali'],
    },
    seasons: [
      { name: 'Summer', months: 'April to June', points: ['Days 37 to 40°C, nights 21 to 26°C', 'Go out before 10 AM, rest in the afternoon', 'May is very hot, so skip hill walks', 'Rooms are often cheaper outside holidays'] },
      { name: 'Monsoon', months: 'July to September', points: ['Days 30 to 32°C, nights 22 to 25°C', 'Green hills and fuller lakes after rain', 'Heaviest rain in July and August', 'Boats and hill roads can close'] },
      { name: 'Winter', months: 'October to March', points: ['Days 24 to 34°C, nights 8 to 18°C', 'Best for walking and boat rides', 'Carry a jacket in December and January', 'Rooms and trains cost more around New Year'] },
    ],
    plan: {
      text: 'The first two days stay in the city. The last morning is for the quiet lake and hills outside it.',
      days: [
        { title: 'Old city', parts: [
          ['Morning', ['City Palace at 9 AM', 'Jagdish Temple by 12, before it shuts']],
          ['Afternoon', ['Lunch in the old city', 'Bagore ki Haveli museum', 'Buy show tickets at 4 PM', 'Gangaur Ghat']],
          ['Evening', ['Dharohar show, 7 to 8 PM', 'Dinner near the lake']],
        ] },
        { title: 'Two lakes', parts: [
          ['Morning', ['Saheliyon ki Bari at 9 AM', 'Walk along Fateh Sagar']],
          ['Afternoon', ['Lunch near Fateh Sagar', 'Boat ride on Lake Pichola']],
          ['Evening', ['Ambrai Ghat before sunset', 'Stay for the palace lights', 'Dinner in the old city']],
        ] },
        { title: 'Hills and home', parts: [
          ['Morning', ['Badi Lake, early', 'Walk up Bahubali Hills if it is dry']],
          ['Afternoon', ['Lunch and check out', 'Shopping at Hathi Pol']],
          ['Evening', ['Train, bus or flight back']],
        ] },
      ],
      note: 'Prefer Sajjangarh? Do it on day 3 in place of Badi Lake. Both do not fit in one morning.',
    },
    reach: {
      from: 'Delhi',
      ways: [
        { name: 'Train', time: 'About 13 hours', fare: 'Sleeper about ₹430', text: 'Mewar Express (12963) runs overnight from Hazrat Nizamuddin to Udaipur City. Chetak Express (20473) leaves from Sarai Rohilla.', best: 'Groups on a budget' },
        { name: 'Bus', time: '12 to 14 hours', fare: '₹560 to ₹1,500', text: 'Direct overnight buses. Most AC sleepers cost ₹750 or more. Pick a boarding point your whole group can reach.', best: 'When trains are full' },
        { name: 'Flight', time: '1 hr 15 min', fare: 'From about ₹4,500', text: 'Direct flights to Dabok. The airport is about 20 km from the city, so add a cab to your budget.', best: 'Short holidays' },
        { name: 'Road', time: '11 to 13 hours', fare: 'Fuel, tolls and vehicle', text: 'Roughly 660 to 680 km, depending on the route. It makes sense when a full vehicle shares the cost.', best: 'Large groups' },
      ],
      tip: 'Book the return train before you pay for a hotel, above all for weekends and the December holidays.',
    },
    cost: {
      text: 'For one person from Delhi, 3 days and 2 nights, sharing a room. Budget means sleeper train, mid-range means 3AC. This is our estimate from prices seen in December 2026, not a package price.',
      rows: [
        ['Travel, both ways', '₹900', '₹2,300'],
        ['Stay, 2 nights', '₹1,200', '₹3,000'],
        ['Food', '₹900', '₹1,500'],
        ['Autos and cabs', '₹500', '₹1,000'],
        ['Tickets and boat', '₹800', '₹1,200'],
      ],
      total: ['₹4,300', '₹9,000'],
      tips: ['Book train tickets early', 'Take a hostel or a shared room', 'Walk in the old city, share autos outside it', 'Pay for one boat ride, not two', 'Have one lake-view dinner, not three'],
    },
    culture: {
      title: 'The story of Mewar',
      description: 'Maharana Udai Singh II founded Udaipur in 1559 and made it the capital of Mewar. His family, the Sisodia Rajputs, built the palaces and lakeside temples you see today. Their taste still shows in the city’s miniature paintings, festivals and clothes.',
      highlights: [
        'Miniature paintings in the old city’s small art shops',
        'Pichwai, the temple art of nearby Nathdwara',
        'Gangaur and the Mewar Festival in spring',
        'Silver jewellery, pottery and printed cloth',
        'Take off your shoes at every temple',
        'Ask before taking photos inside a temple',
      ],
    },
    gallery: [
      { src: udaipur.sunset, alt: 'Lake Pichola at sunset' },
      { src: udaipur.dusk, alt: 'Udaipur from the hills at dusk' },
      { src: udaipur.jagMandir, alt: 'Jag Mandir, the island palace' },
      { src: udaipur.fresco, alt: 'Wall painting in Bagore ki Haveli' },
      { src: udaipur.kumbhalgarh, alt: 'Walls of Kumbhalgarh Fort' },
      { src: udaipur.ranakpur, alt: 'Jain temple at Ranakpur' },
    ],
    tips: [
      'Agree on the auto fare before you sit down, above all from the station and the airport.',
      'Ask where a boat goes and for how long before you pay. A short lake ride is not the same as the Jag Mandir trip.',
      'Check where your hotel is on the map. A cheap room far from the old city can cost you the difference in autos.',
      'Cover your shoulders and knees at temples.',
      'Be careful with anyone offering a free tour. It often ends at a shop that pays them commission.',
      'Carry some cash in small notes for autos and food stalls.',
      'Share rooms, autos and boats with your group, and walk whenever you can.',
    ],
    faqs: [
      { q: 'How many days are enough for Udaipur?', a: 'Three days are enough for the main sights, both lakes and relaxed evenings. Two days work if you skip some museums and gardens. Keep four if you want to add Kumbhalgarh or Chittorgarh.' },
      { q: 'How much does a trip to Udaipur from Delhi cost?', a: 'About ₹4,300 per person for three days if you take a sleeper train, share a room and eat at local places. Around ₹9,000 gets you 3AC and a better room. Shopping and day trips are extra.' },
      { q: 'Can we visit Udaipur in two days?', a: 'Yes. Spend the first day at City Palace, Jagdish Temple, Bagore ki Haveli and the ghats. Use the second for Saheliyon ki Bari, Fateh Sagar and a boat on Lake Pichola. Skip the places outside the city.' },
      { q: 'Which area is best to stay in Udaipur?', a: 'Lal Ghat, Chandpole and Jagdish Chowk are best for a first visit. They are close to the lake, City Palace and the markets. Some lanes are too narrow for cars, so ask the hotel how to reach it.' },
      { q: 'Can we see Udaipur without renting a bike?', a: 'Yes. Walk in the old city and take autos or cabs to Fateh Sagar, Saheliyon ki Bari and Sajjangarh. A rented bike helps for Badi Lake. Check the rental terms and ask for helmets.' },
      { q: 'Is Udaipur worth visiting in the monsoon?', a: 'Yes, if you can change plans when it rains. The hills turn green between July and September. Boats may stop and hill roads may close, so keep the museums for wet hours.' },
      { q: 'Is Udaipur safe for a group of friends?', a: 'It is a regular tourist city, and normal care is enough. Stay together at night, use known cabs and avoid the hill viewpoints after dark. Keep your hotel’s address and phone number with you.' },
    ],
    nearbyDestinations: ['Kumbhalgarh', 'Ranakpur', 'Chittorgarh', 'Nathdwara', 'Eklingji', 'Haldighati', 'Jaisamand Lake', 'Rajsamand Lake', 'Mount Abu'],
  },
  'dharamshala': {
    name: 'Dharamshala',
    also: 'McLeodganj and Triund',
    slug: 'dharamshala',
    theme: 'dharamshala',
    image: dharamshala.triund,
    cardPhotos: [
      ['Triund', dharamshala.triund],
      ['Gyuto Monastery', dharamshala.gyuto],
      ['Bhagsu Waterfall', dharamshala.waterfall],
      ['McLeodganj market', dharamshala.market],
      ['Evening at Triund', dharamshala.evening],
    ],
    description: 'A budget trip from Delhi to Dharamshala, McLeodganj and Bhagsu, with Tibetan food, monasteries and a day trek to Triund.',
    location: 'Kangra district, Himachal Pradesh',
    bestTime: 'March to June, October to November',
    idealDuration: '3 to 4 days',
    altitude: 'McLeodganj 2,082 m, Triund ~2,850 m',
    nearestAirport: 'Kangra Airport, Gaggal (~18 km from McLeodganj)',
    intro: [
      'This is a good first mountain trip for a group. You get Tibetan food and monasteries in McLeodganj, a waterfall at Bhagsu and one hard day of walking to Triund. It suits college friends and first-time trekkers who can manage a long uphill walk.',
      'The names confuse everyone, so sort them out before you book. Dharamshala is the lower town, with the bus stand and the cricket stadium. McLeodganj is 10 km further up, with the Dalai Lama Temple, the market and most hotels. Bhagsu is a village 2 to 3 km from McLeodganj. Dharamkot sits above it, where the trek starts. Triund is a meadow you can only reach on foot.',
      'Stay in McLeodganj for the market and temple, in Bhagsu for something quieter, or in Dharamkot if the trek is your main plan. A cheap room in lower Dharamshala means paying for the ride up every day.',
    ],
    whyVisit: {
      text: 'You get a town and a real trek in one short holiday. Three days cover the main sights and a day trek to Triund.',
      highlights: [
        'A trek that beginners can do',
        'The Dhauladhar range up close',
        'Momos and thukpa everywhere',
        'Monasteries you can walk into',
        'A waterfall without a long walk',
        'Hostels and shared rooms',
        'A direct overnight bus from Delhi',
      ],
    },
    topPlaces: [
      { name: 'Dalai Lama Temple', image: dharamshala.temple, facts: 'Free, 45 to 90 minutes', description: 'The main Tibetan temple in McLeodganj, also called Tsuglagkhang. Go in the morning and walk around the complex slowly. There is a security check when teachings are on. Photos are fine in the courtyard but not inside the prayer halls.' },
      { name: 'Bhagsunag Temple and Waterfall', image: dharamshala.waterfall, facts: 'Free, 1.5 to 2 hours', description: 'Start at the old temple in Bhagsu and follow the path to the waterfall. It is strongest during and just after the rains, and can shrink to a thin stream by late winter. The rocks near the water are slippery.' },
      { name: 'McLeodganj Market', image: dharamshala.market, facts: 'Free, 1 to 2 hours', description: 'Prayer flags, woollens, Tibetan crafts and plenty of places to eat, all on a few narrow streets. Weekend evenings get packed. Check prices at two or three shops before you buy.' },
      { name: 'St John in the Wilderness', image: dharamshala.church, facts: 'Free, 30 to 45 minutes', description: 'A stone church from 1852, standing among deodar trees on the road between Dharamshala and McLeodganj. Look for the Belgian stained glass. Stop here on your way up or down, so you do not pay for a separate taxi.' },
      { name: 'Norbulingka Institute', image: dharamshala.norbulingka, facts: 'About ₹50, 9 AM to 5 PM, 1.5 to 2 hours', description: 'A Tibetan art centre in Sidhpur, about 12 km from McLeodganj. Watch people paint thangkas and carve wood, then sit in the garden. Workshops may be closed on Sundays and Tibetan holidays, so call first.' },
      { name: 'Gyuto Monastery', image: dharamshala.gyuto, facts: 'Free, 30 to 45 minutes', description: 'A bright yellow monastery in Sidhbari with the mountains right behind it. It is close to Norbulingka, so see both in one go. Dress modestly, and ask before you photograph the monks.' },
      { name: 'Dharamkot', description: 'A small village above McLeodganj with cafés and forest paths. Spend an afternoon here before or after the trek. Carry cash for the smaller shops.' },
      { name: 'Naddi Viewpoint and Dal Lake', description: 'Naddi looks straight at the Dhauladhar range. Go early, before the clouds come up. Dal Lake is on the way, but it is a small pond, so do not go only for that.' },
      { name: 'HPCA Cricket Stadium', description: 'Known for the mountains behind it. Usually open to visitors on days without a match, from 9:30 AM to 5 PM, for about ₹30. It can shut without notice, so check first.' },
      { name: 'Dharamshala Skyway', description: 'A 5 minute ropeway from the lower town to McLeodganj. ₹550 one way, ₹800 return. It was shut for repairs in October 2026 and we could not confirm that it is running again, so call 01892 223302 first.' },
    ],
    trek: {
      name: 'Triund',
      text: [
        'Triund is a grassy ridge at about 2,850 m, with the Dhauladhar wall right in front of you. The path is clear and needs no climbing skill, but it goes uphill almost all the way. Most people start from Dharamkot. Starting from McLeodganj adds about 3.5 km each way.',
        'Do it as a day trek. Start at sunrise, eat your packed lunch at the top and turn back early, so that you are down before the light goes. Tea stalls on the way open and close with the season, so carry your own food and water.',
      ],
      photo: { src: dharamshala.ridge, alt: 'The ridge at Triund' },
      facts: [
        ['Distance', '5.5 km one way from Dharamkot'],
        ['Going up', '4 to 5 hours'],
        ['Coming down', '3 to 4 hours'],
        ['Difficulty', 'Moderate'],
      ],
      rule: {
        title: 'Winter rule since 22 December 2026',
        points: [
          'Go only with a licensed guide. Solo and unguided treks are banned.',
          'Give the trekker form and signed affidavit at the police station before you start, and tell them when you are back.',
          'Walk only between sunrise and sunset.',
          'If the weather department issues a warning, the trek stops at once.',
        ],
        camping: 'This also means no night at the top for now. For other months, the forest department started limiting camping to 240 tents in October 2026, given out through registered guides. Ask to see the permission before you pay for a tent. Rules change, so check again in the week you travel.',
      },
      stages: [
        { name: 'Dharamkot', text: 'Meet your guide and start at sunrise. The first part climbs through trees.' },
        { name: 'Galu Temple', text: 'A small temple with a tea shop close by. Fill your bottle before you go on.' },
        { name: 'Forest path', text: 'Pine and rhododendron. Some easy stretches, but the climb never really stops.' },
        { name: 'The 22 curves', text: 'The steep part. Take short breaks and do not race the group ahead.' },
        { name: 'Triund', text: 'The trees end and the mountains open up. Eat, rest and start down early.' },
      ],
      carry: ['Shoes with good grip', '2 litres of water', 'Packed lunch and snacks', 'Warm jacket and extra socks', 'Rain jacket', 'Your own medicines and first aid', 'Charged phone and power bank', 'Government ID and trek papers'],
      safety: [
        'Lightning or heavy rain: get off the open ridge and listen to your guide.',
        'Snow: the top can be icy even when McLeodganj is dry.',
        'Dark: be back before sunset. Night trekking is banned.',
        'Skip it if you have a heart, breathing or knee problem, unless your doctor says yes.',
      ],
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Star, name: 'Tibetan side', description: 'See the Dalai Lama Temple in the morning, then walk the market and eat a plate of momos.' },
        { icon: Waves, name: 'Waterfall', description: 'The walk to Bhagsu Waterfall is short. Good for anyone who wants to skip the full trek.' },
        { icon: Mountain, name: 'Trek', description: 'One full day for Triund with a licensed guide. Keep the evening after it empty.' },
        { icon: Camera, name: 'Slow afternoon', description: 'Sit in a Dharamkot café, or catch the morning view from Naddi.' },
      ],
    },
    adventure: {
      text: 'Most of this is free. The trek guide is the one thing worth paying for.',
      activities: ['Eat momos in McLeodganj', 'Walk to Bhagsu Waterfall', 'Sit through prayers at a monastery', 'Buy handmade prayer flags', 'See the Dhauladhar from Naddi', 'Watch thangka painters at work', 'Visit a tea garden', 'Take a forest walk in Dharamkot'],
    },
    dayTrips: [
      { name: 'Kangra Fort', distance: '25 to 30 km, 1 hour', text: 'An old hill fort above the river. The easiest one to fit into 3 days.' },
      { name: 'Palampur', distance: '45 to 50 km, 2 hours', text: 'Tea gardens and easy walks. Good if someone in your group skips the trek.' },
      { name: 'Masroor Temples', distance: '55 to 65 km, 2 to 2.5 hours', text: 'Temples cut out of rock. With Kangra Fort it takes most of a day.' },
      { name: 'Bir Billing', distance: '70 to 75 km, 2.5 to 3 hours', text: 'Known for paragliding, which depends on the weather. Add a fourth day for it.' },
      { name: 'Kareri Lake', distance: '45 km to the village, then a trek', text: 'A lake at about 2,934 m. It needs its own trip and a guide, so not on a 3 day plan.' },
    ],
    food: {
      text: 'McLeodganj is the place for Tibetan food, and Himachali meals are easier to find lower down. Small eateries cost much less than the rooftop cafés.',
      dishes: ['Momos', 'Thukpa', 'Thenthuk', 'Tingmo', 'Shapta', 'Siddu', 'Madra', 'Kangri dham'],
    },
    seasons: [
      { name: 'Summer', months: 'March to June', points: ['Days 20 to 32°C, nights 10 to 20°C', 'Long days help on the trek', 'May and June are crowded', 'Triund: yes'] },
      { name: 'Monsoon', months: 'July to September', points: ['Days 22 to 28°C, nights 17 to 20°C', 'The waterfall is at its strongest', 'Landslides can block roads', 'Triund: skip it, the path is slippery'] },
      { name: 'Autumn', months: 'October and November', points: ['Days 20 to 26°C, nights 8 to 15°C', 'Often the clearest mountain views', 'Cold once the sun goes down', 'Triund: yes, a great time'] },
      { name: 'Winter', months: 'December to February', points: ['Days 10 to 18°C, nights 0 to 7°C', 'Snow is possible, never promised', 'Some places keep shorter hours', 'Triund: only with a guide and papers'] },
    ],
    plan: {
      text: 'You arrive by overnight bus on day 1 and leave by overnight bus on day 3. The trek gets the middle day, when you are rested.',
      days: [
        { title: 'McLeodganj and Bhagsu', parts: [
          ['Morning', ['Reach Dharamshala bus stand', 'Go up to McLeodganj, check in', 'Dalai Lama Temple']],
          ['Afternoon', ['Tibetan lunch in the market', 'Bhagsunag Temple', 'Walk to the waterfall']],
          ['Evening', ['Submit your trek papers', 'Early dinner and sleep']],
        ] },
        { title: 'Triund', parts: [
          ['Morning', ['Start from Dharamkot at sunrise', 'Galu Temple, then the forest path']],
          ['Afternoon', ['Packed lunch at the top', 'Start down early', 'Back before sunset']],
          ['Evening', ['Tell the police station you are back', 'Hot thukpa and rest']],
        ] },
        { title: 'Lower Dharamshala', parts: [
          ['Morning', ['Check out, take your bags', 'St John church', 'Cricket stadium, if open']],
          ['Afternoon', ['Lunch in the lower town', 'Norbulingka Institute', 'Gyuto Monastery']],
          ['Evening', ['Overnight bus to Delhi']],
        ] },
      ],
      note: 'Rain on the trek day? Do not push it. Swap day 2 and day 3 if the next day looks clear, or see Norbulingka and Gyuto instead.',
    },
    reach: {
      from: 'Delhi',
      ways: [
        { name: 'Overnight bus', time: '11 to 14 hours', fare: '₹780 to ₹1,680', text: 'HRTC runs direct buses to Dharamshala. Ordinary costs about ₹780 to ₹830, AC about ₹1,000 and Volvo about ₹1,650. From the bus stand, a local bus up to McLeodganj is ₹20 to ₹30 and a taxi ₹300 to ₹500.', best: 'Most groups' },
        { name: 'Train', time: '7 to 10 hours, then 3 to 4 by road', fare: 'Sleeper about ₹300 to ₹400', text: 'Jhelum Express (11077) leaves New Delhi around 9:35 PM and reaches Pathankot Cantt in the morning. Shri Shakti Express (22461) is quicker but gets there at 2 AM. From there it is 91 km by bus or taxi.', best: 'When buses are full' },
        { name: 'Flight', time: 'About 1 hr 30 min', fare: 'Changes by date', text: 'Direct flights from Delhi land at Kangra Airport in Gaggal. Bad weather can cancel them. An HRTC minibus to McLeodganj costs ₹100, or take a taxi.', best: 'Short holidays' },
        { name: 'Road', time: '11 to 14 hours', fare: 'Fuel, tolls and vehicle', text: 'About 500 km through Chandigarh and Una. McLeodganj jams up on weekends, and parking is hard to find.', best: 'Full vehicles' },
      ],
      tip: 'The small Kangra Valley train is a nice ride, but parts of the line have been shut in recent years. Check what is running before you plan around it.',
    },
    cost: {
      text: 'For one person from Delhi, 3 days and 2 nights in the hills, sharing a room. Budget means the ordinary bus, mid-range means Volvo. Bus fares are from December 2026. The rest is our estimate, not a package price.',
      rows: [
        ['Bus, both ways', '₹1,600', '₹3,300'],
        ['Stay, 2 nights', '₹1,200', '₹2,400'],
        ['Food', '₹1,000', '₹1,600'],
        ['Local buses and taxis', '₹500', '₹900'],
        ['Your share of the trek guide', '₹1,500', '₹2,200'],
        ['Tickets', '₹80', '₹80'],
      ],
      total: ['₹5,880', '₹10,480'],
      tips: ['Share one guide across the whole group', 'Take the local bus up, not a taxi', 'Travel on weekdays if you can', 'Carry lunch for the trek', 'Skip the ropeway'],
    },
    culture: {
      title: 'Tibet in the Kangra hills',
      description: 'McLeodganj has been home to the Dalai Lama and a large Tibetan community for decades, and the Central Tibetan Administration works from here. You will see prayer wheels, monks and Tibetan food all over town. The Kangra valley around it has its own people, painting and food.',
      highlights: [
        'Prayer flags come in five colours: blue, white, red, green and yellow',
        'Losar, the Tibetan New Year, falls around February or March',
        'Gaddi shepherds have crossed the Dhauladhar with their flocks for generations',
        'Thangka and Kangra miniature painting are both still made here',
        'Walk around temples and turn prayer wheels clockwise',
        'Take your shoes off where asked, and keep quiet during prayers',
      ],
    },
    gallery: [
      { src: dharamshala.evening, alt: 'Evening light on the Dhauladhar' },
      { src: dharamshala.group, alt: 'One of our groups near McLeodganj' },
      { src: dharamshala.tents, alt: 'Shops and tents at Triund' },
      { src: dharamshala.paints, alt: 'Thangka paints at Norbulingka' },
      { src: dharamshala.snow, alt: 'McLeodganj after snow' },
      { src: dharamshala.kangraFort, alt: 'A gate of Kangra Fort' },
    ],
    tips: [
      'Ask if a taxi fare is per person or for the whole vehicle before you get in.',
      'Friday nights and Saturdays are the worst for traffic. Leave early for your return bus.',
      'Carry cash. Small stalls and local buses may not take UPI.',
      'Phone network drops on the trek. Download an offline map and tell someone your plan.',
      'Pack a warm jacket even in May. Triund is much colder than the town.',
      'Bring every wrapper and bottle back down from Triund.',
      'Book rooms near where you will spend your time. It saves more than a cheap room far away.',
    ],
    faqs: [
      { q: 'How hard is the Triund trek for a beginner?', a: 'It is moderate, and a fit beginner can do it. There is no climbing, but you walk uphill for 4 to 5 hours and some parts are steep. Take stairs or long walks for two weeks before you come.' },
      { q: 'Can we do Triund in one day?', a: 'Yes, and that is how we suggest doing it. Start from Dharamkot at sunrise and keep 7 to 9 hours for walking. Under the winter rule you must have a licensed guide and be back before sunset.' },
      { q: 'Is camping allowed in Triund?', a: 'Not under the winter rule of 22 December 2026, because every trek has to finish before sunset. In other months camping is limited and goes through registered guides. Ask for the permission before you pay anyone.' },
      { q: 'Should we stay in Dharamshala or McLeodganj?', a: 'McLeodganj, for a first visit. The market, the Dalai Lama Temple and Bhagsu are all close by. Lower Dharamshala is only handy if you have an early bus or a match to watch.' },
      { q: 'How much does a McLeodganj trip from Delhi cost?', a: 'About ₹5,880 per person for three days with an ordinary bus, a shared room and a shared trek guide. With a Volvo and a better room it comes to about ₹10,480.' },
      { q: 'What is the best month to visit McLeodganj?', a: 'October, if you want clear views and a dry trek. March to May is also good. July to September is wet, and winter brings cold nights and extra rules for the trek.' },
      { q: 'Does it snow in McLeodganj?', a: 'Sometimes, mostly between December and February. It does not happen on fixed dates and some winters see very little. Triund gets more snow than the town, so check the forecast and the trek rules together.' },
    ],
    nearbyDestinations: ['Palampur', 'Bir Billing', 'Kangra', 'Masroor', 'Andretta', 'Baijnath', 'Chamunda Devi', 'Dalhousie'],
  },
  'jibhi': {
    name: 'Jibhi',
    also: 'Tirthan Valley',
    slug: 'jibhi',
    theme: 'jibhi',
    image: jibhi.lake,
    cardPhotos: [
      ['Serolsar Lake', jibhi.lake],
      ['Bridge in Jibhi', jibhi.bridge],
      ['Tirthan river', jibhi.river],
      ['Chehni Kothi', jibhi.kothi],
      ['Snow peaks from Jalori Pass', jibhi.peaks],
    ],
    description: 'A budget trip from Delhi to Jibhi and Tirthan Valley, with Mini Thailand, Jalori Pass, Serolsar Lake and old wooden villages.',
    location: 'Kullu district, Himachal Pradesh',
    bestTime: 'April to June, October to November',
    idealDuration: '3 to 4 days',
    altitude: 'Jibhi ~1,900 m, Jalori Pass ~3,120 m',
    nearestAirport: 'Kullu Airport, Bhuntar (~50 km)',
    intro: [
      'Come here for forest walks, a wooden homestay and one good trek. It suits a small group of friends who like slow days. If you want shopping, clubs or a new sight every hour, you will be bored by the second evening.',
      'Jibhi and Tirthan Valley are not the same place. Both roads start at Banjar, the main market town. One climbs 8 km to Jibhi, then goes on to Shoja and Jalori Pass. The other follows the Tirthan river to Ghushaini, also written Gushaini. Jibhi to Ghushaini is 19 km, about an hour.',
      'Stay in Jibhi for a first trip. It is close to the waterfall, Mini Thailand and the pass. Pick Shoja to wake up nearer the pass, or Ghushaini for the river and the national park. Banjar is only useful for its bus stand, ATMs and shops.',
    ],
    whyVisit: {
      text: 'You spend most of the day outside, and one homestay works for the whole trip. Three days cover the short walks, one trek and the Tirthan side.',
      highlights: [
        'Deodar forest right behind the village',
        'A lake walk that beginners can do',
        'Old towers of wood and stone',
        'A waterfall 15 minutes from the market',
        'Homestays that suit a group',
        'Direct overnight buses from Delhi',
      ],
    },
    topPlaces: [
      { name: 'Jibhi Waterfall', image: jibhi.waterfall, facts: 'About ₹20, 9 AM to 5 PM, 1 hour', description: 'A 10 to 15 minute walk from the market, over two or three wooden bridges. The fall is not tall, and the forest path is the better half. Go when the gate opens. In winter the bridges can stay icy until late morning.' },
      { name: 'Jalori Pass', image: jibhi.jalori, facts: 'Free, depends on snow, 1 to 2 hours', description: 'A 3,120 m pass, 12 km above Jibhi. You get wide views, a small temple of Jalori Mata and a few tea stalls. The last part of the road is steep, so take a local driver. Snow usually shuts it from late December to March.' },
      { name: 'Serolsar Lake', image: jibhi.budhiNagin, facts: 'Free, 5 to 6 hours with the walk', description: 'A small green lake in the forest, 5 km on foot from Jalori Pass. The wooden temple beside it belongs to Budhi Nagin. People hold the lake sacred, so do not step in or leave plastic behind.' },
      { name: 'Raghupur Fort', image: jibhi.raghupur, facts: 'Free, 2 to 3 hours with the walk', description: 'Broken walls and a small stone temple on an open ridge, about 2.5 km from Jalori Pass. Little of the fort is left. You come for the grass and the view. Start early, because fog hides the ridge later in the day.' },
      { name: 'Chehni Kothi', image: jibhi.kothi, facts: 'Free, half a day', description: 'A tower about 30 m tall, built from deodar beams and stone without any cement. The 1905 earthquake took its top floors. From Bagi it is a 45 to 60 minute walk uphill. You see it from outside, as the door is usually shut.' },
      { name: 'Shringa Rishi Temple', image: jibhi.shringaRishi, facts: 'Free, 30 to 45 minutes', description: 'A carved wooden temple in Bagi, about 9 km from Jibhi. The Chehni Kothi walk starts here, so see both together. Take off your shoes, and ask before you take photos inside.' },
      { name: 'Ghushaini and the Tirthan River', image: jibhi.river, facts: 'Free, 1.5 to 2 hours', description: 'The main village on the Tirthan side, 19 km from Jibhi. Walk through the village and eat by the river. Look at the water from the bank only. The current is stronger than it looks, and the level can rise fast.' },
      { name: 'Shoja', image: jibhi.shoja, facts: 'Free, 1 hour', description: 'A forest village 7 km above Jibhi, on the way to the pass. Stop for tea and a short walk among the trees. It is colder than Jibhi, and in winter it often has snow when Jibhi has none.' },
      { name: 'Mini Thailand (Kulhi Katandi)', description: 'Two huge rocks leaning over a small pool, 1.4 km from Jibhi market and 5 to 10 minutes down some steps. Entry is about ₹20 to ₹30. It is a small spot, so 30 minutes is enough. Go before 10 AM on weekends, and stay out of the water after rain.' },
      { name: 'Chhoie Waterfall', description: 'Taller than Jibhi Waterfall, and free. It is a forest walk of 30 to 60 minutes each way from the road near Nagini, on the Tirthan side. Ask in the village about the path after heavy rain.' },
    ],
    trek: {
      name: 'Serolsar Lake',
      text: ['A forest path of oak and deodar, mostly level with small ups and downs. The lake is at almost the same height as the pass, so you never climb for long. It is a long walk but not a hard one.'],
      photo: { src: jibhi.lakeWide, alt: 'Serolsar Lake in its ring of forest' },
      facts: [
        ['Distance', '5 km one way'],
        ['Time', 'About 2 hours each way'],
        ['Difficulty', 'Easy to moderate'],
        ['Best months', 'April to June, late September to early November'],
      ],
      pair: {
        title: 'Two treks from Jalori Pass',
        choose: 'First trek ever? Pick Serolsar Lake. Raghupur Fort is half as long but steeper, with bigger views. Fit walkers can do both in one day, but it leaves no time for bad weather.',
        name: 'Raghupur Fort',
        text: ['The first kilometre goes through forest. Then you climb about 230 m up open grass to the ridge, where the fort walls and a small pond are. There is no shade and no shelter up there, so turn back if clouds come in.'],
        photo: { src: jibhi.pond, alt: 'The pond on the Raghupur ridge' },
        facts: [
          ['Distance', '2.5 km one way'],
          ['Time', '2 to 3 hours in all'],
          ['Difficulty', 'Moderate, steep in parts'],
          ['Best months', 'May to June, October to mid November'],
        ],
      },
      rule: {
        title: 'Jalori Pass this winter',
        points: [
          'The pass shut again by 28 December 2026 after fresh snow. Only 4x4 vehicles were let over.',
          'Buses were going only up to Shoja on 26 December.',
          'On 16 December the Kullu administration asked tourists to stay away from the pass.',
          'Both treks start at the pass. If it is shut, neither is possible.',
        ],
        camping: 'This can change in a few hours. Ask your homestay the evening before you go. In normal months we found no permit or guide rule for either trek, but take a local guide if there is snow or fog. Ask in the village before you plan a night in a tent.',
      },
      stages: [
        { name: 'Jalori Mata Temple', text: 'The path starts beside it. Look at the sky before you do.' },
        { name: 'Into the forest', text: 'Level and shady, with old oak trees on both sides.' },
        { name: 'Halfway', text: 'Small ups and downs. Phone network is weak from here.' },
        { name: 'Budhi Nagin Temple', text: 'You see the wooden roof first, then the water.' },
        { name: 'The lake', text: 'Eat, rest and turn back by 1 PM on the same path.' },
      ],
      carry: ['Shoes with good grip', '1 to 2 litres of water', 'Packed lunch and snacks', 'Warm jacket and extra socks', 'Rain jacket', 'Your own medicines', 'Charged phone and power bank', 'Cash, there is no ATM at the pass'],
      safety: [
        'Snow and ice: do not walk without a local guide and proper shoes.',
        'Fog or rain: turn back. The Raghupur ridge is easy to get lost on.',
        'Dark: finish by 4 PM. There are no lights on the path.',
        'Skip it if you have a heart, breathing or knee problem, unless your doctor says yes.',
      ],
    },
    bestThings: {
      title: 'Best Things to Do',
      items: [
        { icon: Star, name: 'Sleep in a wooden house', description: 'Pick a homestay in Jibhi or Shoja. Ask about the heater, hot water and parking before you pay.' },
        { icon: Waves, name: 'Walk by the Tirthan', description: 'Go through Ghushaini and Nagini on foot. The village paths are better than any viewpoint here.' },
        { icon: Mountain, name: 'Trek from the pass', description: 'Serolsar Lake for an easy long day, Raghupur Fort for a short steep one.' },
        { icon: Utensils, name: 'Eat trout', description: 'Many homestays cook it. To fish yourself you need a licence, and the season is closed from November to February.' },
      ],
    },
    adventure: {
      text: 'Nearly everything here is free or under ₹50. A car for the day is what costs money.',
      activities: ['Cross the bridges to Jibhi Waterfall', 'See Mini Thailand before the crowd', 'Climb up to Chehni Kothi', 'Drink tea at Jalori Pass', 'Walk in the forest at Shoja', 'Watch stars from your homestay', 'Eat fresh siddu with ghee', 'See the park centre at Sai Ropa'],
    },
    dayTrips: [
      { name: 'Great Himalayan National Park', distance: '13 km to Sai Ropa, 40 minutes', text: 'See the park centre at Sai Ropa, or take a guided day walk outside the core area. The core needs a permit from the Sai Ropa office. Fits day 3.' },
      { name: 'Sainj Valley', distance: '40 to 50 km, 1.5 to 2 hours', text: 'Shangarh meadow is the reason to go. It needs a full day, so only with a fourth day.' },
      { name: 'Kullu', distance: '60 to 70 km, 2 to 2.5 hours', text: 'Good for shawls and buses. Not worth a day of a short trip.' },
      { name: 'Kasol', distance: '90 to 105 km, 3 to 4 hours', text: 'A different valley with a different crowd. Keep it for its own trip.' },
      { name: 'Manali', distance: 'About 100 km, 3.5 to 4.5 hours', text: 'Too far for a day trip. You would spend the whole day in the car.' },
    ],
    food: {
      text: 'Most meals will be at your homestay, so tell them the evening before what you want. The cafés are in Jibhi market. There is less choice on the Tirthan side.',
      dishes: ['Siddu', 'Trout', 'Madra', 'Babru', 'Chha gosht', 'Aktori', 'Sepu vadi', 'Dham'],
    },
    seasons: [
      { name: 'Summer', months: 'March to June', points: ['Days 17 to 26°C, nights 4 to 14°C', 'May and June weekends are full', 'March can still be snowy up high', 'Jalori Pass: usually open from April'] },
      { name: 'Monsoon', months: 'July to September', points: ['Days 23 to 24°C, nights 14 to 17°C', 'Waterfalls are at their best', 'Landslides can block the road from Aut', 'Jalori Pass: open, but the drive is risky'] },
      { name: 'Autumn', months: 'October and November', points: ['Days 17 to 20°C, nights 4 to 9°C', 'Clear skies and dry paths', 'Less crowded than May', 'Jalori Pass: usually open'] },
      { name: 'Winter', months: 'December to February', points: ['Days 11 to 14°C, nights around 0°C', 'Snow in Jibhi is possible, not sure', 'Ice on the bridges and steps', 'Jalori Pass: often shut for weeks'] },
    ],
    plan: {
      text: 'You arrive by overnight bus on day 1 and leave by overnight bus on day 3. Everything on day 1 is on foot, so the car is needed only for two days.',
      days: [
        { title: 'Jibhi on foot', parts: [
          ['Morning', ['Reach Jibhi, have breakfast', 'Leave your bags at the homestay', 'Jibhi Waterfall']],
          ['Afternoon', ['Lunch in the market', 'Mini Thailand', 'Village walk']],
          ['Evening', ['Ask about the pass for tomorrow', 'Dinner and early sleep']],
        ] },
        { title: 'Jalori Pass and a trek', parts: [
          ['Morning', ['Leave by 8, tea at the pass', 'Walk to Serolsar Lake']],
          ['Afternoon', ['Packed lunch at the lake', 'Back at the pass by 4', 'Stop in Shoja']],
          ['Evening', ['Hot siddu at the homestay']],
        ] },
        { title: 'Tirthan Valley', parts: [
          ['Morning', ['Check out, take your bags', 'Chhoie Waterfall walk']],
          ['Afternoon', ['Lunch in Ghushaini', 'Village walk by the river', 'Park centre at Sai Ropa']],
          ['Evening', ['Drive down to Aut', 'Overnight bus to Delhi']],
        ] },
      ],
      note: 'Pass shut? Do Shringa Rishi Temple and Chehni Kothi on day 2 instead. That walk does not use the Jalori road and is open all year.',
    },
    reach: {
      from: 'Delhi',
      ways: [
        { name: 'Overnight bus', time: '10 to 12 hours', fare: 'From about ₹600, AC ₹900 to ₹1,600', text: 'Some private buses go up to Jibhi, others drop you at Aut Tunnel. Check the drop point before you pay. From Aut it is 33 km. A direct local bus costs ₹83, but there are only about two a day, so most people change at Banjar.', best: 'Most groups' },
        { name: 'Train and bus', time: '3 hours, then 7 to 9 by road', fare: 'Chair car about ₹420 to ₹855', text: 'Take a morning train to Chandigarh. Vande Bharat (22447) leaves New Delhi at 5:50 AM and Kalka Shatabdi (12011) at 7:40 AM. Then take a Kullu or Manali bus and get down at Aut.', best: 'People who cannot sleep on a bus' },
        { name: 'Flight', time: 'No direct flight this winter', fare: 'Changes by date', text: 'Alliance Air stopped its Delhi to Kullu flight after 24 October 2026, and the winter schedule runs to late March 2027. Flights with a change cost more and still leave you 50 km from Jibhi.', best: 'Nobody on a budget, for now' },
        { name: 'Road', time: '11 to 14 hours', fare: 'Fuel, tolls and vehicle', text: 'About 510 km through Chandigarh, Mandi and Aut. The road from Aut to Banjar is narrow and was badly broken in September 2026. Cross it in daylight and fill fuel at Aut or Banjar.', best: 'Full vehicles' },
      ],
      tip: 'Always come from the Aut side. The road from Shimla goes over Jalori Pass, and snow can shut it without warning.',
    },
    cost: {
      text: 'For one person from Delhi, 3 days and 2 nights in the hills, sharing a room. Budget means six people in one Bolero, mid-range means four in a small car. Taxi rates are for this snow season, until February 2027. The rest is our estimate, not a package price.',
      rows: [
        ['Bus, both ways', '₹1,800', '₹3,000'],
        ['Stay, 2 nights', '₹1,200', '₹2,400'],
        ['Food', '₹900', '₹1,500'],
        ['Taxi share, 2 days', '₹1,670', '₹1,750'],
        ['Trek guide', 'No guide', '₹1,000'],
        ['Tickets', '₹50', '₹50'],
      ],
      total: ['₹5,620', '₹9,700'],
      tips: ['Fill the car: six people pay half of what three do', 'Walk everywhere on day 1', 'Book one homestay for both nights', 'Come on weekdays', 'Eat at the homestay, not the cafés'],
    },
    culture: {
      title: 'Houses of wood and stone',
      description: 'The old houses here are built in the kath-kuni way. Long deodar beams are laid between rows of stone, with no cement, so the walls can move a little in an earthquake and stay standing. Every village also has its own devta, a local god who is asked before weddings, fairs and big decisions.',
      highlights: [
        'At Fagli, around February, men dance in masks and skirts of dry grass',
        'The devta travels between villages on a decorated palanquin',
        'Women still weave pattu, the warm woollen wrap',
        'Apples, garlic and peas are the main crops',
        'Some temples do not allow leather, so ask first',
        'Never touch a temple wall or drum without asking',
      ],
    },
    gallery: [
      { src: jibhi.fagli, alt: 'Dancers in grass skirts, Jibhi' },
      { src: jibhi.house, alt: 'A kath-kuni house near Banjar' },
      { src: jibhi.gorge, alt: 'Path beside the Tirthan' },
      { src: jibhi.sheep, alt: 'Sheep on the Raghupur ridge' },
      { src: jibhi.snow, alt: 'Clearing snow above Jibhi' },
      { src: jibhi.peaks, alt: 'Snow peaks from Jalori Pass' },
    ],
    tips: [
      'Take out cash in Banjar. Do not count on an ATM in Jibhi or Ghushaini.',
      'Phone network changes from one bend to the next. Save an offline map and your homestay number.',
      'Stay out of the river. In December 2025 the district banned people from going near rivers for the winter, with fines from ₹1,000. Ask if the ban is on when you come.',
      'Keep the music low. A village council near Banjar has banned loudspeakers and DJs from 10 PM to 6 AM, for guests too.',
      'Do not drive to Jalori yourself in snow. Shaded bends below Shoja stay icy all day.',
      'Pack a warm jacket even in May. Nights are cold, and the pass is colder.',
      'Carry your wrappers back down. There is no one to clean the forest paths.',
    ],
    faqs: [
      { q: 'Should we stay in Jibhi or Tirthan Valley?', a: 'Jibhi, for a first visit. The waterfall, Mini Thailand and Jalori Pass are all close. Choose Ghushaini on the Tirthan side if you want a quiet stay by the river. The two are 19 km apart, about an hour by car.' },
      { q: 'Is Jalori Pass open in winter?', a: 'Not reliably. It shut and opened again several times in December 2026, and only 4x4 vehicles were allowed on 28 December. It is often closed until March. Ask your homestay the evening before.' },
      { q: 'Which trek is easier, Serolsar Lake or Raghupur Fort?', a: 'Serolsar Lake. It is longer at 5 km each way, but the path is mostly level. Raghupur Fort is about 2.5 km each way with a steep climb in the second half.' },
      { q: 'Can we visit Jibhi without a car?', a: 'Yes. Take a direct bus from Delhi, or change at Aut and Banjar. The waterfall and Mini Thailand are walks from the market. Hire a taxi for Jalori Pass and Tirthan, because local buses are few.' },
      { q: 'Does it snow in Jibhi?', a: 'Sometimes, between December and February. This December the village mostly got rain while Jalori Pass got deep snow. If you only want to see snow, plan for Shoja, which is higher.' },
      { q: 'How many days are enough for Jibhi and Tirthan?', a: 'Three days cover Jibhi, one trek and a day in Tirthan. Take four if you want both treks, or a proper walk in the Great Himalayan National Park.' },
      { q: 'How much does a Jibhi trip from Delhi cost?', a: 'About ₹5,620 per person for three days if six of you share a car and rooms. With a better bus, a better room and a trek guide it comes to about ₹9,700.' },
    ],
    nearbyDestinations: ['Kasol', 'Manali', 'Banjar', 'Shangarh', 'Sainj', 'Kullu', 'Ani', 'Narkanda'],
  },
};

// Alternative spellings that should resolve to an existing page.
export const destinationAliases: Record<string, string> = {
  'mussoorie': 'mussorie',
  'solang-valley': 'solang',
  'dharamsala': 'dharamshala',
  'mcleodganj': 'dharamshala',
  'mcleod-ganj': 'dharamshala',
  'triund': 'dharamshala',
  'triund-trek': 'dharamshala',
  'tirthan-valley': 'jibhi',
  'tirthan': 'jibhi',
  'jibhi-tirthan-valley': 'jibhi',
  'jalori-pass': 'jibhi',
  'shoja': 'jibhi',
};

// Map a "Nearby destinations" label to a page we actually have, if any.
const nearbySlugs: Record<string, string> = {
  'Manali': 'manali',
  'Mussoorie': 'mussorie',
  'Kasol': 'kasol',
  'Rishikesh': 'rishikesh',
  'Dalhousie': 'dalhousie',
  'Spiti': 'spiti',
  'Solang Valley': 'solang',
  'Landour': 'landour',
  'Dehradun': 'dehradun',
  'Udaipur': 'udaipur',
  'Dharamshala': 'dharamshala',
  'McLeod Ganj': 'dharamshala',
  'McLeodganj': 'dharamshala',
  'Triund': 'dharamshala',
  'Jibhi': 'jibhi',
  'Tirthan Valley': 'jibhi',
  'Jalori Pass': 'jibhi',
};

export function getDestination(slug: string | undefined): Destination | undefined {
  if (!slug) return undefined;
  const key = slug.toLowerCase();
  return destinationsData[destinationAliases[key] ?? key];
}

export function nearbySlug(name: string): string | undefined {
  return nearbySlugs[name];
}
