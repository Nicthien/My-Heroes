export interface Position {
  x: number;
  y: number;
  level?: MapLevelId;
}

export type MapLevelId = "surface" | "underground";

export enum TerrainType {
  GRASS = "grass",
  WATER = "water",
  MOUNTAIN = "mountain",
  FOREST = "forest",
  DIRT = "dirt",
  SAND = "sand",
  SNOW = "snow",
  SWAMP = "swamp",
  LAVA = "lava",
  // Rough: surface badland (125 PM, Stronghold-native). Subterranean: underground
  // cave floor (100 PM, Dungeon-native). See ADVENTURE_MOVEMENT_RULES.md.
  ROUGH = "rough",
  SUBTERRANEAN = "subterranean",
}

export enum BuildingType {
  CASTLE = "castle",
  VILLAGE_HALL = "village_hall",
  TOWN_HALL = "town_hall",
  CITY_HALL = "city_hall",
  CAPITOL = "capitol",
  TAVERN = "tavern",
  MARKET = "market",
  BARRACKS = "barracks",
  SHIPYARD = "shipyard",
  FORT = "fort",
  CITADEL = "citadel",
  CASTLE_KEEP = "castle_keep",
  BLACKSMITH = "blacksmith",
  MAGE_GUILD = "mage_guild",
  MAGE_GUILD_2 = "mage_guild_2",
  MAGE_GUILD_3 = "mage_guild_3",
  MAGE_GUILD_4 = "mage_guild_4",
  MAGE_GUILD_5 = "mage_guild_5",
  RESOURCE_SILO = "resource_silo",
  DWELLING_1 = "dwelling_1",
  DWELLING_2 = "dwelling_2",
  DWELLING_3 = "dwelling_3",
  DWELLING_4 = "dwelling_4",
  DWELLING_5 = "dwelling_5",
  DWELLING_6 = "dwelling_6",
  DWELLING_7 = "dwelling_7",
  UPG_DWELLING_1 = "upg_dwelling_1",
  UPG_DWELLING_2 = "upg_dwelling_2",
  UPG_DWELLING_3 = "upg_dwelling_3",
  UPG_DWELLING_4 = "upg_dwelling_4",
  UPG_DWELLING_5 = "upg_dwelling_5",
  UPG_DWELLING_6 = "upg_dwelling_6",
  UPG_DWELLING_7 = "upg_dwelling_7",
  UNIQUE_1 = "unique_1",
  UNIQUE_2 = "unique_2",
  UNIQUE_3 = "unique_3",
  UNIQUE_4 = "unique_4",
  UNIQUE_5 = "unique_5",
  UNIQUE_6 = "unique_6",
}

export enum Faction {
  CASTLE = "castle",
  RAMPART = "rampart",
  TOWER = "tower",
  INFERNO = "inferno",
  NECROPOLIS = "necropolis",
  DUNGEON = "dungeon",
  STRONGHOLD = "stronghold",
  FORTRESS = "fortress",
  CONFLUX = "conflux",
}

export enum HeroClass {
  KNIGHT = "knight",
  CLERIC = "cleric",
  RANGER = "ranger",
  DRUID = "druid",
  ALCHEMIST = "alchemist",
  WIZARD = "wizard",
  DEMONIAC = "demoniac",
  HERETIC = "heretic",
  DEATH_KNIGHT = "death_knight",
  NECROMANCER = "necromancer",
  OVERLORD = "overlord",
  WARLOCK = "warlock",
  BARBARIAN = "barbarian",
  BATTLE_MAGE = "battle_mage",
  BEASTMASTER = "beastmaster",
  WITCH = "witch",
  CHANNELER = "channeler",
  ELEMENTALIST = "elementalist",
}

export enum UnitType {
  PIKEMAN = "pikeman",
  HALBERDIER = "halberdier",
  ARCHER = "archer",
  MARKSMAN = "marksman",
  GRIFFIN = "griffin",
  ROYAL_GRIFFIN = "royal_griffin",
  SWORDSMAN = "swordsman",
  CRUSADER = "crusader",
  MONK = "monk",
  ZEALOT = "zealot",
  CAVALIER = "cavalier",
  CHAMPION = "champion",
  ANGEL = "angel",
  ARCHANGEL = "archangel",
  CENTAUR = "centaur",
  CENTAUR_CAPTAIN = "centaur_captain",
  DWARF = "dwarf",
  BATTLE_DWARF = "battle_dwarf",
  WOOD_ELF = "wood_elf",
  GRAND_ELF = "grand_elf",
  PEGASUS = "pegasus",
  SILVER_PEGASUS = "silver_pegasus",
  DENDROID = "dendroid",
  DENDROID_SOLDIER = "dendroid_soldier",
  UNICORN = "unicorn",
  WAR_UNICORN = "war_unicorn",
  GREEN_DRAGON = "green_dragon",
  GOLD_DRAGON = "gold_dragon",
  GREMLIN = "gremlin",
  MASTER_GREMLIN = "master_gremlin",
  GARGOYLE = "gargoyle",
  OBSIDIAN_GARGOYLE = "obsidian_gargoyle",
  GOLEM = "golem",
  IRON_GOLEM = "iron_golem",
  MAGE = "mage",
  ARCH_MAGE = "arch_mage",
  GENIE = "genie",
  MASTER_GENIE = "master_genie",
  NAGA = "naga",
  NAGA_QUEEN = "naga_queen",
  GIANT = "giant",
  TITAN = "titan",
  IMP = "imp",
  FAMILIAR = "familiar",
  GOG = "gog",
  MAGOG = "magog",
  HELL_HOUND = "hell_hound",
  CERBERUS = "cerberus",
  DEMON = "demon",
  HORNED_DEMON = "horned_demon",
  PIT_FIEND = "pit_fiend",
  PIT_LORD = "pit_lord",
  EFREET = "efreet",
  EFREET_SULTAN = "efreet_sultan",
  DEVIL = "devil",
  ARCH_DEVIL = "arch_devil",
  SKELETON = "skeleton",
  SKELETON_WARRIOR = "skeleton_warrior",
  WALKING_DEAD = "walking_dead",
  ZOMBIE = "zombie",
  WIGHT = "wight",
  WRAITH = "wraith",
  VAMPIRE = "vampire",
  VAMPIRE_LORD = "vampire_lord",
  LICH = "lich",
  POWER_LICH = "power_lich",
  BLACK_KNIGHT = "black_knight",
  DREAD_KNIGHT = "dread_knight",
  BONE_DRAGON = "bone_dragon",
  GHOST_DRAGON = "ghost_dragon",
  TROGLODYTE = "troglodyte",
  INFERNAL_TROGLODYTE = "infernal_troglodyte",
  HARPY = "harpy",
  HARPY_HAG = "harpy_hag",
  BEHOLDER = "beholder",
  EVIL_EYE = "evil_eye",
  MEDUSA = "medusa",
  MEDUSA_QUEEN = "medusa_queen",
  MINOTAUR = "minotaur",
  MINOTAUR_KING = "minotaur_king",
  MANTICORE = "manticore",
  SCORPICORE = "scorpicore",
  RED_DRAGON = "red_dragon",
  BLACK_DRAGON = "black_dragon",
  GOBLIN = "goblin",
  HOBGOBLIN = "hobgoblin",
  WOLF_RIDER = "wolf_rider",
  WOLF_RAIDER = "wolf_raider",
  ORC = "orc",
  ORC_CHIEFTAIN = "orc_chieftain",
  OGRE = "ogre",
  OGRE_MAGE = "ogre_mage",
  ROC = "roc",
  THUNDERBIRD = "thunderbird",
  CYCLOPS = "cyclops",
  CYCLOPS_KING = "cyclops_king",
  BEHEMOTH = "behemoth",
  ANCIENT_BEHEMOTH = "ancient_behemoth",
  GNOLL = "gnoll",
  GNOLL_MARAUDER = "gnoll_marauder",
  LIZARDMAN = "lizardman",
  LIZARD_WARRIOR = "lizard_warrior",
  SERPENT_FLY = "serpent_fly",
  DRAGON_FLY = "dragon_fly",
  BASILISK = "basilisk",
  GREATER_BASILISK = "greater_basilisk",
  GORGON = "gorgon",
  MIGHTY_GORGON = "mighty_gorgon",
  WYVERN = "wyvern",
  WYVERN_MONARCH = "wyvern_monarch",
  HYDRA = "hydra",
  CHAOS_HYDRA = "chaos_hydra",
  PIXIE = "pixie",
  SPRITE = "sprite",
  AIR_ELEMENTAL = "air_elemental",
  STORM_ELEMENTAL = "storm_elemental",
  WATER_ELEMENTAL = "water_elemental",
  ICE_ELEMENTAL = "ice_elemental",
  FIRE_ELEMENTAL = "fire_elemental",
  ENERGY_ELEMENTAL = "energy_elemental",
  EARTH_ELEMENTAL = "earth_elemental",
  MAGMA_ELEMENTAL = "magma_elemental",
  PSYCHIC_ELEMENTAL = "psychic_elemental",
  MAGIC_ELEMENTAL = "magic_elemental",
  FIREBIRD = "firebird",
  PHOENIX = "phoenix",
  NYMPH = "nymph",
  OCEANID = "oceanid",
  CREW_MATE = "crew_mate",
  SEAMAN = "seaman",
  PIRATE = "pirate",
  CORSAIR = "corsair",
  SEA_DOG = "sea_dog",
  STORMBIRD = "stormbird",
  AYSSID = "ayssid",
  SEA_WITCH = "sea_witch",
  SORCERESS = "sorceress",
  NIX = "nix",
  NIX_WARRIOR = "nix_warrior",
  SEA_SERPENT = "sea_serpent",
  HASPID = "haspid",
  HALFLING_FACTORY = "halfling_factory",
  HALFLING_GRENADIER = "halfling_grenadier",
  MECHANIC = "mechanic",
  ENGINEER = "engineer",
  ARMADILLO = "armadillo",
  BELLWETHER_ARMADILLO = "bellwether_armadillo",
  AUTOMATON = "automaton",
  SENTINEL_AUTOMATON = "sentinel_automaton",
  SANDWORM = "sandworm",
  OLGOI_KHORKHOI = "olgoi_khorkhoi",
  GUNSLINGER = "gunslinger",
  BOUNTY_HUNTER = "bounty_hunter",
  COUATL = "couatl",
  CRIMSON_COUATL = "crimson_couatl",
  DREADNOUGHT = "dreadnought",
  JUGGERNAUT = "juggernaut",
  KOBOLD = "kobold",
  KOBOLD_FOREMAN = "kobold_foreman",
  MOUNTAIN_RAM = "mountain_ram",
  ARGALI = "argali",
  SNOW_ELF = "snow_elf",
  STEEL_ELF = "steel_elf",
  YETI = "yeti",
  YETI_RUNEMASTER = "yeti_runemaster",
  SHAMAN = "shaman",
  GREAT_SHAMAN = "great_shaman",
  MAMMOTH = "mammoth",
  WAR_MAMMOTH = "war_mammoth",
  JOTUNN = "jotunn",
  JOTUNN_WARLORD = "jotunn_warlord",
  PEASANT = "peasant",
  HALFLING = "halfling",
  BOAR = "boar",
  ROGUE = "rogue",
  LEPRECHAUN = "leprechaun",
  MUMMY = "mummy",
  NOMAD = "nomad",
  SHARPSHOOTER = "sharpshooter",
  SATYR = "satyr",
  STEEL_GOLEM = "steel_golem",
  TROLL = "troll",
  GOLD_GOLEM = "gold_golem",
  FANGARM = "fangarm",
  DIAMOND_GOLEM = "diamond_golem",
  ENCHANTER = "enchanter",
  FAERIE_DRAGON = "faerie_dragon",
  RUST_DRAGON = "rust_dragon",
  CRYSTAL_DRAGON = "crystal_dragon",
  AZURE_DRAGON = "azure_dragon",
  BALLISTA = "ballista",
  FIRST_AID_TENT = "first_aid_tent",
  AMMO_CART = "ammo_cart",
  CATAPULT = "catapult",
  KING = "king",
}

export interface Resources {
  gold: number;
  wood: number;
  ore: number;
  mercury: number;
  crystals: number;
  gems: number;
  sulfur: number;
}

export type ResourceKey = keyof Resources;

export interface HeroStats {
  attack: number;
  defense: number;
  spellPower: number;
  knowledge: number;
  morale: number;
  luck: number;
}

export type HeroArtifactSlot =
  | "weapon"
  | "shield"
  | "torso"
  | "helmet"
  | "necklace"
  | "feet"
  | "ringLeft"
  | "ringRight"
  | "misc1"
  | "misc2"
  | "misc3"
  | "misc4";

export interface HeroArtifactBag {
  inventory: string[];
  equipment: Partial<Record<HeroArtifactSlot, string>>;
}

export interface UnitStack {
  id: string;
  unitType: UnitType;
  count: number;
  health: number;
  maxHealth: number;
  position: number;
  /** Combat only: attack and defense granted by the owner hero's creature specialty. */
  specialtyBonus?: number;
}

export interface Hero {
  id: string;
  name: string;
  class: HeroClass;
  specialty?: string;
  level: number;
  experience: number;
  stats: HeroStats;
  mana: number;
  hasSpellBook: boolean;
  knownSpellIds?: string[] | null;
  activeSpellEffects?: Array<{ spellId: string }> | null;
  artifacts: HeroArtifactBag;
  skills?: Partial<Record<string, "basic" | "advanced" | "expert">>;
  warMachines?: { ballista?: boolean; firstAid?: boolean; ammoCart?: boolean };
  pendingSkillChoices?: Array<{ level: number; options: string[]; primaryGain?: "attack" | "defense" | "spellPower" | "knowledge" }>;
  position: Position;
  movement: number;
  maxMovement: number;
  armies: UnitStack[];
}

export interface TavernHeroOffer {
  templateId: string;
  heroId?: string;
  name: string;
  class: HeroClass;
  faction: Faction;
  specialty: string;
  level?: number;
  returning?: boolean;
  armyCount?: number;
}

export interface Town {
  id: string;
  name: string;
  faction: Faction;
  townType?: Faction;
  position: Position;
  level: number;
  buildings: BuildingType[];
  garrison: UnitStack[];
  availableRecruits: Partial<Record<UnitType, number>>;
  tavernOffer?: TavernHeroOffer[];
  lastBuiltTurn?: number | null;
  isNeutral?: boolean;
  neutralGarrison?: UnitStack[];
  spellLibrary?: string[];
  artifactOffer?: string[];
}

export interface GameCalendar {
  dayNumber: number;
  dayOfWeek: number;
  weekNumber: number;
  weekOfMonth: number;
  monthNumber: number;
  monthOfYear: number;
  yearNumber: number;
}

export interface MapTile {
  x: number;
  y: number;
  terrain: TerrainType;
  elevation: number;
  isPassable: boolean;
  movementCost: number;
  object?: MapObject;
  zoneId?: number;
  decor?: DecorItem;
  road?: RoadType;
  worldEdge?: WorldEdgeTile;
}

export type RoadType = "paved" | "gravel" | "dirt";

export interface WorldEdgeTile {
  kind: "rock" | "water";
  rimHeight: number;
  dropDepth: number;
  variant: number;
  retainsWater?: boolean;
}

export interface DecorItem {
  type: DecorKind;
  blocking: boolean;
  variant?: number;
}

export type DecorKind =
  | "tree-pine"
  | "tree-oak"
  | "tree-dead"
  | "bramble-thicket"
  | "fallen-log-barricade"
  | "willow-swamp-grove"
  | "birch-grove"
  | "deadwood-thicket"
  | "flowering-hedge"
  | "grass-oak-copse"
  | "grass-bramble-mound"
  | "grass-flowering-hedge"
  | "grass-reed-thicket"
  | "grass-root-barricade"
  | "grass-sapling-grove"
  | "forest-pine-grove"
  | "forest-broadleaf-grove"
  | "forest-underwood-thicket"
  | "forest-stump-ferns"
  | "forest-birch-pine-screen"
  | "forest-deadfall"
  | "dirt-thorn-scrub"
  | "dirt-dead-brush"
  | "dirt-dry-log-barrier"
  | "dirt-root-snarl"
  | "dirt-cactus-brush"
  | "dirt-bramble-ravine"
  | "sand-cactus-cluster"
  | "sand-desert-scrub"
  | "sand-palm-stump"
  | "sand-agave-barrier"
  | "sand-tumbleweed-heap"
  | "sand-saltbush-clump"
  | "snow-pine-grove"
  | "snow-birch-thicket"
  | "snow-deadwood-barrier"
  | "snow-bramble-mound"
  | "snow-evergreen-drift"
  | "snow-shrub-wall"
  | "mountain-pine-rock"
  | "mountain-cliff-brush"
  | "mountain-deadwood"
  | "mountain-mossy-roots"
  | "mountain-fir-grove"
  | "mountain-rhododendron"
  | "swamp-willow-grove"
  | "swamp-mangrove-tangle"
  | "swamp-reed-thicket"
  | "swamp-cypress-cluster"
  | "swamp-bog-bramble"
  | "swamp-fungus-log"
  | "lava-charred-thorns"
  | "lava-ember-roots"
  | "lava-ash-fungus"
  | "lava-scorched-deadwood"
  | "lava-sulfur-shrub"
  | "lava-obsidian-bramble"
  | "underground-stalagmite-cluster"
  | "underground-crystal-ribs"
  | "underground-mushroom-thicket"
  | "underground-rubble-pillar"
  | "underground-root-snarl"
  | "massif-mountain-granite-2x2"
  | "massif-mountain-snowcap-2x2"
  | "massif-mountain-pine-2x2"
  | "massif-mountain-volcanic-2x2"
  | "massif-mountain-desert-2x2"
  | "massif-mountain-mossy-2x2"
  | "rock-large"
  | "rock-small"
  | "boulder-cluster"
  | "bush"
  | "flower"
  | "cactus"
  | "skull"
  | "log"
  | "grass-tuft"
  | "reef"
  | "kelp"
  | "driftwood"
  | "crystal-spire"
  | "obelisk"
  | "ruins"
  | "campfire";

export enum ResourceBuildingType {
  GOLD_MINE = "gold_mine",
  SAWMILL = "sawmill",
  ORE_PIT = "ore_pit",
  ALCHEMIST_LAB = "alchemist_lab",
  CRYSTAL_CAVERN = "crystal_cavern",
  GEM_POND = "gem_pond",
  SULFUR_DUNE = "sulfur_dune",
}

export interface ResourceBuilding {
  id: string;
  type: ResourceBuildingType;
  position: Position;
  ownerId: string | null;
  guardianPower: number;
}

export interface Gate {
  id: string;
  position: Position;
  ownerId: string | null;
  garrison: UnitStack[];
  guardianPower: number;
}

export interface Boat {
  id: string;
  position: Position;
  ownerId: string | null;
  heroId: string | null;
  faction: Faction | string;
}

export enum AdventureBuildingType {
  OBSERVATORY = "observatory",
  CAMPFIRE = "campfire",
  LIGHTHOUSE = "lighthouse",
  STARGATE = "stargate",
  SUBTERRANEAN_GATE = "subterranean_gate",
  EXTERNAL_DWELLING = "external_dwelling",
  ARENA = "arena",
  MERCENARY_CAMP = "mercenary_camp",
  MARLETTO_TOWER = "marletto_tower",
  STAR_AXIS = "star_axis",
  GARDEN_OF_REVELATION = "garden_of_revelation",
  LEARNING_STONE = "learning_stone",
  SCHOOL_OF_WAR = "school_of_war",
  SCHOOL_OF_MAGIC = "school_of_magic",
  LIBRARY_OF_ENLIGHTENMENT = "library_of_enlightenment",
  CARTOGRAPHER = "cartographer",
  REDWOOD_OBSERVATORY = "redwood_observatory",
  MYSTICAL_GARDEN = "mystical_garden",
  STABLES = "stables",
  TEMPLE = "temple",
  FOUNTAIN_OF_FORTUNE = "fountain_of_fortune",
  IDOL_OF_FORTUNE = "idol_of_fortune",
  MAGIC_WELL = "magic_well",
  MAGIC_SHRINE = "magic_shrine",
  WATER_MILL = "water_mill",
  WATER_WHEEL = "water_wheel",
  ABANDONED_WAGON = "abandoned_wagon",
  CRATE = "crate",
  SKELETON = "skeleton",
  OBELISK = "obelisk",
  WARRIOR_TOMB = "warrior_tomb",
  CURSED_ALTAR = "cursed_altar",
  SPELL_SHRINE_1 = "spell_shrine_1",
  SPELL_SHRINE_2 = "spell_shrine_2",
  SPELL_SHRINE_3 = "spell_shrine_3",
  TREE_OF_KNOWLEDGE = "tree_of_knowledge",
  SEER_HUT = "seer_hut",
  MERMAID = "mermaid",
  BUOY = "buoy",
  FLOTSAM = "flotsam",
  SEA_CHEST = "sea_chest",
  TREASURE_CHEST = "treasure_chest",
  PANDORA_BOX = "pandora_box",
  WAR_MACHINE_FACTORY = "war_machine_factory",
}

export type AdventureBuildingVisitMode = "once" | "once_per_player" | "repeatable";

export interface AdventureBuildingState {
  visitedAdventureBuildings?: string[];
  playerAdventureVisits?: Record<string, string[]>;
  heroAdventureVisits?: Record<string, string[]>;
  signaledLighthouses?: Record<string, string[]>;
  mysticalGardenVisits?: Record<string, string>;
  weeklyAdventureVisits?: Record<string, string>;
  /** Seer's Hut quests, by player then by hut. Other players' logs are not sent. */
  quests?: import("./quests").QuestLogs;
}

export interface NeutralArmy {
  id: string;
  status: "ACTIVE" | "DEFEATED" | string;
  position: Position;
  stacks: UnitStack[];
}

export interface MapObject {
  type:
    | "town"
    | "hero"
    | "resource"
    | "artifact"
    | "monster"
    | "building"
    | "combat"
    | "boat"
    | "wall"
    | "gate"
    | "town_footprint"
    | "adventure_building";
  id: string;
  subtype?: string;
  name?: string;
  guardianPower?: number;
  ownerId?: string | null;
  amount?: number;
  targetId?: string;
  targetLevel?: MapLevelId;
  targetPosition?: Position;
  roadAxis?: "x" | "y";
  ownerIndex?: number;
  strategicRole?: "start_wood" | "start_ore" | "start_gold" | "start_rare";
}

export type CombatMode = "AUTO" | "MANUAL";
export type PersistentCombatStatus = "ACTIVE" | "RESOLVED";
export type CombatSide = "attacker" | "defender";

export interface CombatBoardUnit extends UnitStack {
  side: CombatSide;
  ownerPlayerId: string | null;
  heroId?: string | null;
  participantId?: string | null;
  joinsRound: number;
  q: number;
  r: number;
  speed: number;
  minDamage: number;
  maxDamage: number;
  ranged: boolean;
  shots: number;
  hasRetaliated: boolean;
  retaliationsUsed?: number;
  defended: boolean;
  waited: boolean;
  defensePenalty?: number;
  morale?: number;
  moraleApplied?: boolean;
  moraleBonus?: boolean;
  moraleTriggered?: "good" | "bad";
  luck?: number;
  luckTriggered?: boolean;
  statusEffects?: import("./combat/effects").CombatStatusEffect[];
  retaliationsThisRound?: number;
  summoned?: boolean;
  /**
   * Faction-group override for units that aren't catalog creatures (the King),
   * stamped from the owner's faction at board creation so morale and native-terrain
   * logic treat the King as its owner's faction instead of the Pikeman fallback.
   */
  factionGroup?: string;
}

export type HeroSkillLevel = "basic" | "advanced" | "expert";

export interface CombatSideStatsSnapshot {
  attack: number;
  defense: number;
  skills?: Partial<Record<string, HeroSkillLevel>>;
}

export type CombatTerrainType =
  | "rock"
  | "water"
  | "bramble"
  | "fallen_log"
  | "deadwood"
  | "root_snarl"
  | "cactus"
  | "crystal"
  | "reed_thicket"
  | "quicksand"
  | "force_field";

export interface CombatTerrainFeature {
  type: CombatTerrainType;
  q: number;
  r: number;
}

export type CombatEnvironmentTheme =
  | "grass"
  | "forest"
  | "dirt"
  | "sand"
  | "snow"
  | "swamp"
  | "lava"
  | "mountain"
  | "water"
  | "coast"
  | "road"
  | "settlement"
  | "building";

export interface CombatEnvironment {
  terrain: TerrainType;
  elevation: number;
  road?: RoadType;
  objectType?: MapObject["type"];
  objectSubtype?: string;
  nearbyTerrains: Partial<Record<TerrainType, number>>;
  hasNearbyWater: boolean;
  hasNearbyForest: boolean;
  hasNearbyMountain: boolean;
  theme: CombatEnvironmentTheme;
}

export interface CombatParticipant {
  id: string;
  playerId: string;
  heroId: string;
  side: CombatSide;
}

export interface CombatReinforcementRequest {
  id: string;
  combatId: string;
  requesterPlayerId: string;
  requesterHeroId: string;
  targetPlayerId: string;
  side: CombatSide;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt?: string | null;
  decidedAt?: string | null;
}

export interface CombatSurrenderNegotiation {
  id: string;
  combatId: string;
  surrenderingPlayerId: string;
  surrenderingHeroId: string;
  targetPlayerId: string;
  side: CombatSide;
  baseGold: number;
  offer: Resources;
  refusalCount: number;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "FORCED" | "CANCELLED";
  createdAt?: string | null;
  updatedAt?: string | null;
  resolvedAt?: string | null;
}

export interface CombatTruce {
  id: string;
  combatId: string;
  requestedByPlayerId: string;
  requestedByHeroId: string;
  side: CombatSide;
  pauseUntilTurn: number;
  acknowledgedPlayerIds: string[];
  status: "ACTIVE" | "EXPIRED" | "CANCELLED";
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface PersistentCombat {
  id: string;
  gameId: string;
  mode: CombatMode;
  status: PersistentCombatStatus;
  attackerPlayerId: string;
  defenderPlayerId?: string | null;
  attackerHeroId: string;
  defenderHeroId?: string | null;
  neutralArmyId?: string | null;
  gateId?: string | null;
  currentPlayerId?: string | null;
  currentUnitId?: string | null;
  round: number;
  position: Position;
  boardState: {
    units: CombatBoardUnit[];
    initialUnits?: CombatBoardUnit[];
    terrain?: CombatTerrainFeature[];
    environment?: CombatEnvironment;
    spellCastsByRound?: Record<string, string[]>;
    moraleContext?: { attackerHeroMorale?: number; defenderHeroMorale?: number; attackerHeroLuck?: number; defenderHeroLuck?: number };
    siege?: import("./combat/siege").SiegeState;
    sideStats?: {
      attacker: CombatSideStatsSnapshot;
      defender: CombatSideStatsSnapshot;
    };
  };
  turnQueue: string[];
  actionLog: string[];
  participants?: CombatParticipant[];
  reinforcementRequests?: CombatReinforcementRequest[];
  surrenderNegotiations?: CombatSurrenderNegotiation[];
  truces?: CombatTruce[];
  result?: CombatSummary | null;
  visibility?: "full" | "joinable_summary";
}

export interface CombatLoss {
  unitType: UnitType;
  lost: number;
}

export interface CombatSummary {
  winnerId: string;
  winnerPlayerId?: string | null;
  loserId?: string;
  attackerLosses: CombatLoss[];
  defenderLosses: CombatLoss[];
  experienceGained: number;
  log: string[];
  attackerDied?: boolean;
  creatureBankReward?: import("./creature-banks").PendingCreatureBankReward;
  // Loot from defeating a free neutral monster (gold + resources + maybe a minor artifact),
  // surfaced to the winner in the combat result. See `server/grantMonsterReward.ts`.
  monsterLoot?: { gold: number; resources: Partial<Record<string, number>>; artifactId: string | null };
  // Exact post-combat state for non-regenerating winner units (the King): persisted
  // verbatim so they keep their auto-combat wounds instead of healing to full.
  survivorOverrides?: Array<{ id: string; count: number; health: number }>;
}

export interface GameMap {
  width: number;
  height: number;
  tiles: MapTile[][];
  levels?: Partial<Record<MapLevelId, MapLayer>>;
  activeLevel?: MapLevelId;
  seed?: string;
  templateId?: string;
  zones?: ZoneMeta[];
}

export interface MapLayer {
  id: MapLevelId;
  width: number;
  height: number;
  tiles: MapTile[][];
  zones?: ZoneMeta[];
}

export interface ZoneMeta {
  id: number;
  templateZoneId: string;
  type: "player" | "treasure" | "junction";
  mapLevel?: MapLevelId;
  pairedZoneId?: string;
  ownerIndex?: number;
  centerX: number;
  centerY: number;
  baseTerrain: TerrainType;
  value: number;
  hasTown?: boolean;
  townIsNeutral?: boolean;
  treasureDensity?: number;
  pocketCount?: number;
  pocketGuardStrength?: "weak" | "normal" | "strong" | "veryStrong";
  pocketArtifactClass?: "treasure" | "minor" | "major" | "relic";
}

export interface Player {
  id: string;
  userId: string | null;
  name: string;
  isAi: boolean;
  faction: Faction;
  color: string;
  resources: Resources;
  heroes: Hero[];
  tavernHeroes?: TavernHeroOffer[];
  towns: Town[];
  resourceBuildings: ResourceBuilding[];
  isAlive: boolean;
  /** True when the player forfeited the game; such games are excluded from leaderboard stats. */
  surrendered?: boolean;
  turnOrder: number;
  exploredTiles: string[];
  hasEndedTurn: boolean;
  /** ISO start of this player's current-round turn (for the turn timer); null if not started/recorded. */
  turnStartedAt?: string | null;
  turnProgressRatio?: number;
  scoreStats?: import("./score").ScoreStats;
  /** Authoritative total score computed server-side from full (un-sanitized) data. */
  score?: number;
}

export type GameAction =
  | { type: "MOVE_HERO"; heroId: string; path: Position[] }
  | { type: "BUILD_BOAT"; townId: string }
  | { type: "EMBARK_BOAT"; heroId: string; boatId: string }
  | { type: "DISEMBARK_BOAT"; heroId: string; position: Position }
  | { type: "VISIT_ADVENTURE_BUILDING"; heroId: string; buildingId: string; choice?: "attack" | "defense" | "spellPower" | "knowledge" }
  | { type: "DIG_GRAIL"; heroId: string }
  | { type: "CAST_ADVENTURE_SPELL"; heroId: string; spellId: string; target?: Position | { townId?: string } }
  | { type: "ATTACK"; heroId: string; targetId: string }
  | { type: "CAPTURE_TOWN"; heroId: string; townId: string }
  | { type: "CAPTURE_BUILDING"; heroId: string; buildingId: string }
  | { type: "RECRUIT_UNIT"; townId: string; unitType: UnitType; count: number }
  | { type: "MERGE_HERO_STACKS"; heroId: string; sourceStackId: string; targetStackId: string }
  | { type: "SPLIT_HERO_STACK"; heroId: string; sourceStackId: string; count: number }
  | { type: "UPGRADE_TROOPS"; townId: string; unitType: UnitType; count: number; heroId?: string }
  | { type: "TRANSFER_GARRISON_TO_HERO"; townId: string; heroId: string; unitType: UnitType; count: number }
  | { type: "TRANSFER_HERO_TO_GARRISON"; townId: string; heroId: string; unitType: UnitType; count: number }
  | { type: "TRANSFER_GATE_GARRISON_TO_HERO"; gateId: string; heroId: string; unitType: UnitType; count: number }
  | { type: "TRANSFER_HERO_TO_GATE_GARRISON"; gateId: string; heroId: string; unitType: UnitType; count: number }
  | { type: "TRANSFER_HERO_TO_HERO"; fromHeroId: string; toHeroId: string; unitType: UnitType; count: number }
  | { type: "EQUIP_ARTIFACT"; heroId: string; artifactId: string; slot?: HeroArtifactSlot }
  | { type: "UNEQUIP_ARTIFACT"; heroId: string; slot: HeroArtifactSlot }
  | { type: "SCHOLAR_EXCHANGE"; heroId: string; otherHeroId: string }
  | { type: "TRANSFER_ARTIFACT"; fromHeroId: string; toHeroId: string; artifactId: string }
  | { type: "RECRUIT_HERO"; townId: string; templateId: string }
  | { type: "BUILD"; townId: string; building: BuildingType }
  | { type: "CONVERT_TOWN_FACTION"; townId: string }
  | { type: "CLAIM_CREATURE_BANK_REWARD"; bankId: string; heroId: string; creatures?: Partial<Record<UnitType, number>> }
  | { type: "COLLECT_RESOURCE"; heroId: string; position: Position }
  | { type: "FIGHT_MONSTER"; heroId: string; position: Position }
  | { type: "END_TURN" }
  | { type: "SURRENDER_GAME" }
  | { type: "DEV_GRANT_HERO_SKILLS"; heroId: string }
  | { type: "CANCEL_END_TURN" };

export interface CombatState {
  board: (UnitStack | null)[][];
  currentUnitId: string;
  round: number;
  attackerHeroId: string;
  defenderHeroId: string;
  isFinished: boolean;
  winnerId?: string;
}

/**
 * Victory objective selected at game creation, persisted inside `game_config`.
 * "DOMINATION" (last player with a hero or a town) is always evaluated as a
 * fallback; the other types add an alternative, often faster, path to victory.
 */
export type VictoryConditionType = "DOMINATION" | "GOLD" | "TURN_LIMIT" | "CAPTURE_TOWN" | "KING";

export interface VictoryCondition {
  type: VictoryConditionType;
  /** GOLD: gold a player must accumulate to win. */
  goldTarget?: number;
  /** TURN_LIMIT: after this many rounds, the highest score wins. */
  turnLimit?: number;
  /** CAPTURE_TOWN: position of the town that must be captured to win. */
  targetTown?: { x: number; y: number; mapLevel: string };
  /** CAPTURE_TOWN: display name of the target town. */
  targetTownName?: string;
}

export interface GameState {
  id: string;
  status: "PENDING" | "ACTIVE" | "COMPLETED" | "ABANDONED";
  /** Guest-created games are deleted when empty or inactive for 24 hours. */
  isEphemeral?: boolean;
  maxPlayers: number;
  players: Player[];
  map: GameMap;
  turnNumber: number;
  calendar: GameCalendar;
  currentTurnPlayerId: string;
  /** Per-turn time budget in seconds (from game_config); null/absent = no timer. */
  turnTimeLimit?: number | null;
  /** ISO timestamp of when the current player's turn started (for the turn timer). */
  currentTurnStartedAt?: string | null;
  winnerId?: string;
  victoryCondition?: VictoryCondition;
  /** Set when the game is a mission of the solo campaign. */
  campaignMissionId?: string;
  activeCombats?: PersistentCombat[];
  neutralArmies?: NeutralArmy[];
  gates?: Gate[];
  boats?: Boat[];
  adventureVisits?: AdventureBuildingState;
  actionLog?: import("./server/action-log").GameActionLogEntry[];
  /** Per-(requesting-)player view of the buried Grail; absent on legacy games. */
  grailHint?: import("./grail").GrailHint | null;
}
