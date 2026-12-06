import { Route, Routes, useLocation } from 'react-router';

import './i18n/config';
import React from 'react';
import { Character } from '@/pages/Character';
import { Home } from '@/pages/Home';
import { Kill } from '@/pages/Kill';
import { Guild } from '@/pages/Guild';
import { GuildRegister } from '@/pages/GuildRegister';
import { Search } from '@/pages/Search';
import { SearchGuild } from '@/pages/SearchGuild';
import { PlayerFeudPage } from '@/pages/PlayerFeudPage';
import { GuildFeudPage } from '@/pages/GuildFeudPage';
import { GuildFeudStart } from '@/pages/GuildFeudStart';
import { Kills } from '@/pages/Kills';
import { ZoneComparison } from '@/pages/ZoneComparison';
import { Activity } from '@/pages/Activity';
import { Scenario } from '@/pages/Scenario';
import { ZoneMap } from '@/pages/ZoneMap';
import { Zone } from '@/pages/Zone';
import { Zones } from '@/pages/Zones';
import { Skirmish } from '@/pages/Skirmish';
import { Item } from '@/pages/Item';
import { ItemCompare } from '@/pages/ItemCompare';
import { GameObjects } from '@/pages/GameObjects';
import { RankedLeaderboard } from '@/pages/RankedLeaderboard';
import { Items } from '@/pages/Items';
import { Creatures } from '@/pages/Creatures';
import { Creature } from '@/pages/Creature';
import { Quests } from '@/pages/Quests';
import { Quest } from '@/pages/Quest';
import { InstanceRuns } from '@/pages/InstanceRuns';
import { InstanceRun } from '@/pages/InstanceRun';
import { Instances } from '@/pages/Instances';
import { InstanceEncounterRun } from '@/pages/InstanceEncounterRun';
import { GameObject } from '@/pages/GameObject';
import { Storylines } from '@/pages/Storylines';
import { Storyline } from '@/pages/Storyline';
import { StorylineEntry } from '@/pages/StorylineEntry';
import { StorylineActivity } from '@/pages/StorylineActivity';
import { InstanceStatistics } from '@/pages/InstanceStatistics';
import { Instance } from '@/pages/Instance';
import { Events } from '@/pages/Events';
import { CloakGallery } from '@/pages/CloakGallery';
import { MainNav } from '@/components/global/MainNav';
import { RedirectKeepingSearch } from '@/components/global/RedirectKeepingSearch';
const GearPreviewPage = React.lazy(() =>
  import('@/pages/GearPreviewPage').then((module) => ({
    default: module.GearPreviewPage,
  })),
);

// Extend the Window interface to include gtag
declare global {
  var gtag: (...args: any[]) => void;
}

// Send page views to google analytics
const usePageViews = () => {
  const location = useLocation();
  React.useEffect(() => {
    if (globalThis.gtag == null) {
      return;
    }
    globalThis.gtag('event', 'pageview', {
      page_location: location.pathname,
    });
  }, [location]);
};

const App = () => {
  usePageViews();

  return (
    <>
      <MainNav />
      <Routes>
        <Route path="/" element={<Home tab="players" />} />
        <Route path="/guilds" element={<Home tab="guilds" />} />
        <Route path="/guild-feud" element={<GuildFeudStart />} />
        <Route path="/guild-register" element={<GuildRegister />} />
        <Route path="/scenarios" element={<Home tab="scenarios" />} />
        <Route path="/kill/:id" element={<Kill />} />
        <Route path="/kills" element={<Kills />} />
        <Route path="/zone-comparison" element={<ZoneComparison />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/character/:id" element={<Character tab="armory" />} />
        <Route
          path="/character/:id/kills"
          element={<Character tab="kills" />}
        />
        <Route
          path="/character/:id/scenarios"
          element={<Character tab="scenarios" />}
        />
        <Route
          path="/character/:id/skirmishes"
          element={<Character tab="skirmishes" />}
        />
        <Route
          path="/character/:id/armory"
          element={<Character tab="armory" />}
        />
        <Route
          path="/character/:id/gear-preview"
          element={
            <React.Suspense fallback={<progress className="progress" />}>
              <GearPreviewPage />
            </React.Suspense>
          }
        />
        <Route
          path="/character/:playerId1/feud/:playerId2"
          element={<PlayerFeudPage />}
        />

        <Route path="/creatures" element={<Creatures />} />
        <Route path="/creature/:id" element={<Creature />} />
        <Route
          path="/creature/:id/quests"
          element={<Creature tab="quests" />}
        />
        <Route
          path="/creature/:id/vendorItems"
          element={<Creature tab="vendorItems" />}
        />
        <Route path="/creature/:id/zone/:zoneId" element={<Creature />} />

        <Route path="/gameobject/:id" element={<GameObject />} />
        <Route path="/gameobject/:id/quests" element={<GameObject />} />
        <Route path="/gameobject/:id/zone/:zoneId" element={<GameObject />} />

        <Route path="/guild/:id" element={<Guild tab="overview" />} />
        <Route path="/guild/:id/kills" element={<Guild tab="kills" />} />
        <Route path="/guild/:id/members" element={<Guild tab="members" />} />
        <Route
          path="/guild/:id/scenarios"
          element={<Guild tab="scenarios" />}
        />
        <Route
          path="/guild/:id/skirmishes"
          element={<Guild tab="skirmishes" />}
        />
        <Route
          path="/guild/:guildId1/feud/:guildId2"
          element={<GuildFeudPage />}
        />

        <Route path="/quests" element={<Quests />} />
        <Route path="/quest/:id" element={<Quest />} />

        <Route path="/search/:query" element={<Search />} />
        <Route path="/search/guild/:query" element={<SearchGuild />} />

        <Route path="/scenario/:id" element={<Scenario tab="scoreboard" />} />
        <Route path="/scenario/:id/kills" element={<Scenario tab="kills" />} />
        <Route
          path="/scenario/:id/skirmishes"
          element={<Scenario tab="skirmishes" />}
        />
        <Route path="/scenario/:id/map" element={<Scenario tab="map" />} />
        <Route path="/skirmishes" element={<Home tab="skirmishes" />} />
        <Route path="/skirmish/:id" element={<Skirmish tab="scoreboard" />} />
        <Route path="/skirmish/:id/kills" element={<Skirmish tab="kills" />} />
        <Route
          path="/skirmish/:id/damage/:characterId"
          element={<Skirmish tab="characterDamage" />}
        />
        <Route
          path="/skirmish/:id/damage"
          element={<Skirmish tab="damage" />}
        />
        <Route path="/zone_heatmap/:id" element={<ZoneMap />} />
        <Route path="/zones" element={<Zones />} />
        <Route path="/zone/:id" element={<Zone />} />

        <Route path="/items" element={<Items />} />
        <Route path="/cloak-gallery" element={<CloakGallery />} />
        <Route path="/items/armor-sets" element={<Items armorSets />} />
        <Route
          path="/equipment"
          element={<RedirectKeepingSearch to="/items" />}
        />
        <Route
          path="/equipment/armor-sets"
          element={<RedirectKeepingSearch to="/items/armor-sets" />}
        />
        <Route path="/item-compare" element={<ItemCompare />} />
        <Route path="/gameobjects" element={<GameObjects />} />
        <Route path="/item/:id" element={<Item tab="vendors" />} />
        <Route path="/item/:id/purchase" element={<Item tab="purchase" />} />
        <Route path="/item/:id/quests" element={<Item tab="quests" />} />
        <Route
          path="/item/:id/drops/creatures"
          element={<Item tab="creatures" />}
        />
        <Route
          path="/item/:id/drops/objects"
          element={<Item tab="gameObjects" />}
        />
        <Route path="/item/:id/chapters" element={<Item tab="chapters" />} />

        <Route path="/instance-runs" element={<InstanceRuns />} />
        <Route path="/instance-run/:id" element={<InstanceRun />} />
        <Route
          path="/instance-run/:instanceRunId/:id"
          element={<InstanceEncounterRun />}
        />

        <Route path="/instances" element={<Instances />} />
        <Route path="/events" element={<Events />} />
        <Route path="/instance/:id" element={<Instance />} />
        <Route
          path="/instance-statistics/:id"
          element={<InstanceStatistics />}
        />

        <Route path="/storylines" element={<Storylines />} />
        <Route path="/storylines/:id" element={<Storyline />} />
        <Route
          path="/storylines/:storylineId/:id"
          element={<StorylineEntry />}
        />
        <Route
          path="/storylines/:storylineId/:storylineEntryId/:id"
          element={<StorylineActivity />}
        />

        <Route path="/ranked-leaderboard" element={<RankedLeaderboard />} />
      </Routes>
    </>
  );
};

export default App;
