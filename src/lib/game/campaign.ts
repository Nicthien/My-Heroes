import { Faction, type Resources, type VictoryConditionType } from "./types";
import type { AiDifficulty } from "./ai/types";
import type { Locale } from "@/lib/i18n/types";

/**
 * The solo campaign: missions played in order on fixed maps. A mission is an
 * ordinary game whose settings come from here instead of the creation wizard;
 * `game_config.campaign.missionId` links the game back to its mission.
 */
interface Text {
  fr: string;
  en: string;
}

export type CampaignBonus =
  | { id: string; kind: "resources"; resources: Partial<Resources> }
  | { id: string; kind: "artifact"; artifactId: string }
  | { id: string; kind: "troops"; tier: 1 | 2 | 3; count: number };

export interface CampaignMission {
  id: string;
  title: Text;
  briefing: Text;
  /** Shown on the victory screen. */
  epilogue: Text;
  faction: Faction;
  enemies: Array<{ name: string; faction: Faction }>;
  mapSize: "S" | "M";
  templateId: string;
  seed: string;
  undergroundEnabled?: boolean;
  victory: { type: VictoryConditionType; goldTarget?: number; turnLimit?: number };
  aiDifficulty: AiDifficulty;
  bonuses: [CampaignBonus, CampaignBonus, CampaignBonus];
}

export const CAMPAIGN_TITLE: Text = { fr: "La Couronne brisée", en: "The Broken Crown" };

const MALREC = { name: "Malrec le Pâle", faction: Faction.NECROPOLIS };
const OSKAR = { name: "Oskar le Banni", faction: Faction.STRONGHOLD };
const YSOLDE = { name: "Ysolde des Cendres", faction: Faction.INFERNO };
const THARN = { name: "Tharn des Marais", faction: Faction.FORTRESS };

export const CAMPAIGN_MISSIONS: readonly CampaignMission[] = [
  {
    id: "oath",
    title: { fr: "Le serment", en: "The Oath" },
    briefing: {
      fr: "Le vieux roi est mort sans héritier et sa couronne a été brisée en trois. Avant même les funérailles, Oskar le Banni a franchi la frontière. Vous n'avez qu'une ville et une poignée de lanciers, mais vous avez juré de tenir.",
      en: "The old king died without an heir, and his crown was broken in three. Before the funeral was even held, Oskar the Banished crossed the border. You have one town and a handful of pikemen, but you swore to hold.",
    },
    epilogue: {
      fr: "Oskar s'enfuit en abandonnant son butin. Parmi les coffres, un éclat d'or : le premier morceau de la couronne.",
      en: "Oskar flees, leaving his plunder behind. Among the chests lies a shard of gold: the first piece of the crown.",
    },
    faction: Faction.CASTLE,
    enemies: [OSKAR],
    mapSize: "S",
    templateId: "duel",
    seed: "COURONNE-1",
    victory: { type: "DOMINATION" },
    aiDifficulty: "simple",
    bonuses: [
      { id: "troops", kind: "troops", tier: 1, count: 20 },
      { id: "gold", kind: "resources", resources: { gold: 5000 } },
      { id: "artifact", kind: "artifact", artifactId: "centaurs_axe" },
    ],
  },
  {
    id: "free-city",
    title: { fr: "La cité libre", en: "The Free City" },
    briefing: {
      fr: "Une cité neutre garde le deuxième éclat dans son trésor. Elle ne le vendra pas, et Malrec le Pâle marche déjà vers ses murs. Prenez la cité avant lui.",
      en: "A neutral city keeps the second shard in its vault. It will not sell, and Malrec the Pale is already marching on its walls. Take the city before he does.",
    },
    epilogue: {
      fr: "Les portes s'ouvrent, et la cité se range sous votre bannière. Deux éclats sur trois sont à vous. Malrec, lui, n'oublie jamais une défaite.",
      en: "The gates open and the city joins your banner. Two shards out of three are yours. But Malrec never forgets a defeat.",
    },
    faction: Faction.CASTLE,
    enemies: [MALREC],
    mapSize: "M",
    templateId: "duel",
    seed: "COURONNE-2",
    victory: { type: "CAPTURE_TOWN" },
    aiDifficulty: "simple",
    bonuses: [
      { id: "troops", kind: "troops", tier: 2, count: 14 },
      { id: "resources", kind: "resources", resources: { wood: 15, ore: 15 } },
      { id: "artifact", kind: "artifact", artifactId: "boots_speed" },
    ],
  },
  {
    id: "war-chest",
    title: { fr: "Le trésor de guerre", en: "The War Chest" },
    briefing: {
      fr: "Les elfes de la forêt acceptent de vous suivre, à condition que vous puissiez payer la campagne à venir. Menez-les, remplissez les coffres, et gardez Ysolde des Cendres loin de vos mines.",
      en: "The elves of the forest agree to follow you, provided you can pay for the war to come. Lead them, fill the coffers, and keep Ysolde of the Ashes away from your mines.",
    },
    epilogue: {
      fr: "Les coffres débordent et les archers elfes prêtent serment. Ysolde se retire en promettant de revenir avec des alliés.",
      en: "The coffers overflow and the elven archers swear the oath. Ysolde withdraws, promising to return with allies.",
    },
    faction: Faction.RAMPART,
    enemies: [YSOLDE],
    mapSize: "M",
    templateId: "volcanic-crown",
    seed: "COURONNE-3",
    victory: { type: "GOLD", goldTarget: 60_000 },
    aiDifficulty: "normal",
    bonuses: [
      { id: "gold", kind: "resources", resources: { gold: 6000 } },
      { id: "troops", kind: "troops", tier: 3, count: 8 },
      { id: "artifact", kind: "artifact", artifactId: "buckler_gnoll_king" },
    ],
  },
  {
    id: "council",
    title: { fr: "Le conseil des mages", en: "The Council of Mages" },
    briefing: {
      fr: "Les mages de la Tour départageront les prétendants : dans quatre semaines, ils soutiendront le domaine le plus puissant. Tharn et Ysolde se présentent aussi. Prenez la tête des troupes de la Tour et prouvez votre valeur.",
      en: "The mages of the Tower will choose between the claimants: in four weeks they will support the mightiest realm. Tharn and Ysolde are also in the running. Take command of the Tower's troops and prove your worth.",
    },
    epilogue: {
      fr: "Le conseil a tranché en votre faveur. Les mages révèlent où se cache le dernier éclat : au cou de Malrec.",
      en: "The council rules in your favor. The mages reveal where the last shard lies: around Malrec's neck.",
    },
    faction: Faction.TOWER,
    enemies: [THARN, YSOLDE],
    mapSize: "M",
    templateId: "broken-kingdoms",
    seed: "COURONNE-4",
    victory: { type: "TURN_LIMIT", turnLimit: 28 },
    aiDifficulty: "normal",
    bonuses: [
      { id: "resources", kind: "resources", resources: { mercury: 10, crystals: 10, gems: 10, sulfur: 10 } },
      { id: "troops", kind: "troops", tier: 2, count: 16 },
      { id: "artifact", kind: "artifact", artifactId: "helm_chaos" },
    ],
  },
  {
    id: "uncrowned",
    title: { fr: "Le roi sans couronne", en: "The Uncrowned King" },
    briefing: {
      fr: "Le peuple vous appelle déjà roi, et vos ennemis aussi : ils ne cherchent plus vos villes, mais votre tête. Protégez votre Roi, et faites tomber ceux d'Oskar et de Tharn. Méfiez-vous des souterrains.",
      en: "The people already call you king, and so do your enemies: they no longer want your towns, but your head. Protect your King, and bring down those of Oskar and Tharn. Beware of the underground.",
    },
    epilogue: {
      fr: "Oskar et Tharn sont tombés. Il ne reste qu'un nom sur la liste, et il vous attend derrière ses remparts d'os.",
      en: "Oskar and Tharn have fallen. One name is left on the list, waiting for you behind walls of bone.",
    },
    faction: Faction.CASTLE,
    enemies: [OSKAR, THARN],
    mapSize: "M",
    templateId: "volcanic-crown",
    seed: "COURONNE-5",
    undergroundEnabled: true,
    victory: { type: "KING" },
    aiDifficulty: "normal",
    bonuses: [
      { id: "troops", kind: "troops", tier: 3, count: 10 },
      { id: "gold", kind: "resources", resources: { gold: 8000 } },
      { id: "artifact", kind: "artifact", artifactId: "pendant_courage" },
    ],
  },
  {
    id: "crown",
    title: { fr: "La couronne retrouvée", en: "The Crown Restored" },
    briefing: {
      fr: "Malrec porte le dernier éclat, et Ysolde a rejoint sa cause. Ils sont plus riches que vous et leurs armées grandissent plus vite. Il n'y aura pas de trêve : que le dernier debout ramasse la couronne.",
      en: "Malrec wears the last shard, and Ysolde has joined his cause. They are richer than you and their armies grow faster. There will be no truce: let the last one standing pick up the crown.",
    },
    epilogue: {
      fr: "Les trois éclats sont réunis et la couronne est reforgée. On dit que, ce soir-là, les lanciers du premier jour furent servis avant les princes. Merci d'avoir joué cette campagne !",
      en: "The three shards are joined and the crown is forged anew. They say that on that night, the pikemen of the first day were served before the princes. Thank you for playing this campaign!",
    },
    faction: Faction.CASTLE,
    enemies: [MALREC, YSOLDE],
    mapSize: "M",
    templateId: "jebus-cross",
    seed: "COURONNE-6",
    victory: { type: "DOMINATION" },
    aiDifficulty: "hard",
    bonuses: [
      { id: "troops", kind: "troops", tier: 3, count: 14 },
      { id: "gold", kind: "resources", resources: { gold: 10_000 } },
      { id: "artifact", kind: "artifact", artifactId: "armor_wonder" },
    ],
  },
];

export function getCampaignMission(id: unknown): CampaignMission | null {
  return CAMPAIGN_MISSIONS.find((mission) => mission.id === id) ?? null;
}

export function getGameCampaignMission(gameConfig: unknown): CampaignMission | null {
  return getCampaignMission((gameConfig as { campaign?: { missionId?: unknown } } | null | undefined)?.campaign?.missionId);
}

export function getNextCampaignMission(id: string): CampaignMission | null {
  const index = CAMPAIGN_MISSIONS.findIndex((mission) => mission.id === id);
  return index < 0 ? null : CAMPAIGN_MISSIONS[index + 1] ?? null;
}

/** A mission opens once the previous one is won; the first is always open. */
export function isMissionUnlocked(id: string, completed: ReadonlySet<string>): boolean {
  const index = CAMPAIGN_MISSIONS.findIndex((mission) => mission.id === id);
  return index === 0 || (index > 0 && completed.has(CAMPAIGN_MISSIONS[index - 1].id));
}

/** The mission as the body the game creation route expects. */
export function campaignGameSettings(mission: CampaignMission) {
  return {
    maxPlayers: mission.enemies.length + 1,
    mapSize: mission.mapSize,
    seed: mission.seed,
    templateId: mission.templateId,
    undergroundEnabled: mission.undergroundEnabled ?? false,
    faction: mission.faction,
    victory: mission.victory,
    aiDifficulty: mission.aiDifficulty,
  };
}

export function campaignText(text: Text, locale: Locale): string {
  return locale === "en" ? text.en : text.fr;
}
