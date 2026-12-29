import type { Icon } from '@phosphor-icons/react/dist/lib/types';
import { BedIcon as Bed } from '@phosphor-icons/react/dist/csr/Bed';
import { BinocularsIcon as Binoculars } from '@phosphor-icons/react/dist/csr/Binoculars';
import { BusIcon as Bus } from '@phosphor-icons/react/dist/csr/Bus';
import { CakeIcon as Cake } from '@phosphor-icons/react/dist/csr/Cake';
import { CameraIcon as Camera } from '@phosphor-icons/react/dist/csr/Camera';
import { CampfireIcon as Campfire } from '@phosphor-icons/react/dist/csr/Campfire';
import { CastleTurretIcon as CastleTurret } from '@phosphor-icons/react/dist/csr/CastleTurret';
import { CheckIcon as Check } from '@phosphor-icons/react/dist/csr/Check';
import { FirstAidKitIcon as FirstAidKit } from '@phosphor-icons/react/dist/csr/FirstAidKit';
import { ForkKnifeIcon as ForkKnife } from '@phosphor-icons/react/dist/csr/ForkKnife';
import { HeadsetIcon as Headset } from '@phosphor-icons/react/dist/csr/Headset';
import { HandsPrayingIcon as HandsPraying } from '@phosphor-icons/react/dist/csr/HandsPraying';
import { HouseIcon as House } from '@phosphor-icons/react/dist/csr/House';
import { MapPinIcon as MapPin } from '@phosphor-icons/react/dist/csr/MapPin';
import { MountainsIcon as Mountains } from '@phosphor-icons/react/dist/csr/Mountains';
import { MusicNotesIcon as MusicNotes } from '@phosphor-icons/react/dist/csr/MusicNotes';
import { PersonSimpleHikeIcon as Hike } from '@phosphor-icons/react/dist/csr/PersonSimpleHike';
import { ReceiptIcon as Receipt } from '@phosphor-icons/react/dist/csr/Receipt';
import { RoadHorizonIcon as RoadHorizon } from '@phosphor-icons/react/dist/csr/RoadHorizon';
import { SnowflakeIcon as Snowflake } from '@phosphor-icons/react/dist/csr/Snowflake';
import { StorefrontIcon as Storefront } from '@phosphor-icons/react/dist/csr/Storefront';
import { SunHorizonIcon as SunHorizon } from '@phosphor-icons/react/dist/csr/SunHorizon';
import { TentIcon as Tent } from '@phosphor-icons/react/dist/csr/Tent';
import { TreeIcon as Tree } from '@phosphor-icons/react/dist/csr/Tree';
import { UserCircleIcon as UserCircle } from '@phosphor-icons/react/dist/csr/UserCircle';
import { UsersIcon as Users } from '@phosphor-icons/react/dist/csr/Users';
import { WavesIcon as Waves } from '@phosphor-icons/react/dist/csr/Waves';

/** The first match wins, so "toll taxes" is tested before "vehicle", and "DJ night at hotel" before "hotel". */
const ICONS: [RegExp, Icon][] = [
  [/\b(toll|tax|taxes|parking|allowances?)\b/i, Receipt],
  [/first[- ]aid/i, FirstAidKit],
  [/\b(captain|guide|coordinator|leader)\b/i, UserCircle],
  [/\bsupport?\b/i, Headset],
  [/\bcake\b/i, Cake],
  [/\bphoto/i, Camera],
  [/\bbonfire\b/i, Campfire],
  [/\b(music|dj|games?|fun)\b/i, MusicNotes],
  [/\b(camping|tents?)\b/i, Tent],
  [/\b(stay|hotels?|accommodation|homestays?|camps?|rooms?)\b/i, Bed],
  [/\b(breakfasts?|dinners?|lunch(es)?|meals?)\b/i, ForkKnife],
  [/\b(trek|hike)\b/i, Hike],
  [/\b(sightseeing|visit|excursion)\b/i, Binoculars],
  [/\b(transport\w*|bus|vehicle|traveller|cab|volvo|transfers?)\b/i, Bus],
];
/** What a highlight is about. Same rule: the first match wins. */
const PLACES: [RegExp, Icon][] = [
  [/\bcake\b/i, Cake],
  [/\bbonfire\b/i, Campfire],
  [/\b(music|dj|games?)\b/i, MusicNotes],
  [/\b(breakfasts?|dinners?|lunch(es)?|meals?|caf[eé]s?|food)(?![\p{L}])/iu, ForkKnife],
  [/\b(trek|hike)/i, Hike],
  [/\b(camping|tents?)\b/i, Tent],
  [/\b(photo|reels?)/i, Camera],
  [/\b(temple|darshan|monaster|jyotirling|blessing|sacred|holy|spiritual|devotion)/i, HandsPraying],
  [/\b(waterfalls?|falls|lakes?|rivers?|ghats?|boat|rafting|beach|sangam)\b/i, Waves],
  [/\b(sunrise|sunset)/i, SunHorizon],
  [/\bsnow/i, Snowflake],
  [/\b(forests?|gardens?|jungle|safari)\b/i, Tree],
  [/\b(markets?|shopping|mall)\b/i, Storefront],
  [/\b(forts?|palace|castle)\b/i, CastleTurret],
  [/\b(captain|guide)\b/i, UserCircle],
  [/\b(like-minded|friends?|friendship)\b/i, Users],
  [/\b(villages?|hospitality)\b/i, House],
  [/\b(tunnel|drive|roads?|bridge)\b/i, RoadHorizon],
  [/\b(peaks?|himalaya\w*|mountains?|hills?|ranges?|valleys?|pass|views?)\b/i, Mountains],
  [/\b(stays?|hotels?|accommodation|homestays?)\b/i, Bed],
  [/\b(travel|bus|volvo)\b/i, Bus],
  [/\bgroup\b/i, Users],
];

/** An icon that fits a line of the "Included" list. */
export const iconFor = (text: string) => ICONS.find(([words]) => words.test(text))?.[1] || Check;
/** An icon that fits a trip highlight. */
export const placeIcon = (text: string) => PLACES.find(([words]) => words.test(text))?.[1] || MapPin;
