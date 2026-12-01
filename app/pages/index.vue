<script setup lang="ts">
import dayjs from 'dayjs';

const config = useAppConfig();
const aboutNav = useAboutNav();
const { t } = useI18n();

// 出生天数按「第几天」计（出生当天为第 1 天）；只在客户端渲染，避免预渲染值过期。
const dayOfLife = dayjs().diff(dayjs(config.info.birth), 'day') + 1;

// 常住城市：配置由 KV 提供（见 /api/city），预渲染阶段拿不到，只在客户端取。
const { data: cities } = useCity();
const city = computed(() => cities.value?.resident);
const cityWeather = computed(() => {
  const now = city.value?.weather?.now;
  return now ? `${now.text} ${now.temp}℃` : '';
});
const cityText = computed(() => {
  if (!city.value) return '';
  return cityWeather.value
    ? t('intro.chip.city', { city: city.value.name, weather: cityWeather.value })
    : t('intro.chip.city-no-weather', { city: city.value.name });
});

// 技能仍由数据层声明；语言名走 intro.* i18n key。
const skillChips = computed(() => [
  ...config.tech_stack.map((item) => ({ icon: item.icon, text: item.name })),
  ...config.languages.map((item) => ({
    icon: 'material-symbols:translate',
    text: t(item.i18nKey),
  })),
]);
</script>

<template>
  <AppPage hero data-pagefind-body>
    <!-- Hero：半屏（不用负边距贴顶，AppPage 的边距保持不变） -->
    <div
      class="relative flex min-h-(--hero-height) flex-col items-center justify-center gap-4 text-center">
      <h1 class="font-monos text-2xl font-bold sm:text-3xl">
        <span>{{ $t('about.welcome-to') }}</span>
        <br />
        <span data-pagefind-meta="title">Kuriyona's Space</span>
      </h1>
      <KIcon
        name="material-symbols:expand-more"
        class="absolute bottom-6 left-1/2 -translate-x-1/2 animate-bounce text-3xl text-(--color-text-4)" />
    </div>

    <KCard :title="$t('about.about-me')">
      <p class="whitespace-pre-line">
        {{ $t('intro.greeting') }}
        <NuxtLinkLocale to="/blog/about-name" class="link">{{
          $t('about.about-my-name')
        }}</NuxtLinkLocale>
      </p>
      <div class="mt-4 flex flex-wrap gap-2">
        <KChip variant="outline" icon="material-symbols:cake">
          {{ $t('intro.chip.birth', { date: config.info.birth }) }}
          <ClientOnly>{{ $t('intro.chip.life-days', { days: dayOfLife }) }}</ClientOnly>
        </KChip>
        <KChip variant="outline" icon="material-symbols:psychology">
          {{ $t('intro.chip.mbti', { mbti: config.info.mbti }) }}
        </KChip>
        <KChip variant="outline" icon="material-symbols:palette">
          {{ $t('intro.chip.favorite-color', { color: config.info.favoriteColor }) }}
        </KChip>
        <KChip variant="outline" icon="material-symbols:transgender" to="/trans">
          <span class="trans-text">{{ $t('intro.chip.gaht') }}</span>
        </KChip>
        <!-- 城市来自 /api/city：只在客户端渲染，预渲染阶段不产出空 chip。 -->
        <ClientOnly>
          <KChip v-if="city" variant="outline" icon="material-symbols:location-on">
            {{ cityText }}
            <!-- 悬浮面板：城市地图 SVG + 城市名 / 天气 -->
            <template #hover>
              <KCard level="3" class="w-72">
                <img
                  :src="city.map"
                  :alt="city.name"
                  class="aspect-2/1 w-full rounded-lg object-cover" />
                <div class="mt-2 flex items-center justify-between gap-2 text-xs">
                  <span>{{ city.name }}</span>
                  <span v-if="city.weather?.now" class="flex items-center gap-1">
                    <KIcon :name="weatherIcon(city.weather.now.icon)" class="text-base" />
                    <span>{{ cityWeather }}</span>
                  </span>
                </div>
              </KCard>
            </template>
          </KChip>
        </ClientOnly>
      </div>
      <p class="mt-4 whitespace-pre-line">{{ $t('intro.body') }}</p>
      <h2 class="mt-4 text-lg font-bold">{{ $t('about.skills') }}</h2>
      <div class="mt-2 flex flex-wrap gap-2">
        <KChip v-for="item in skillChips" :key="item.text" :icon="item.icon">
          {{ item.text }}
        </KChip>
      </div>
      <CardGames class="mt-4" />
      <CardContact class="mt-4" />
    </KCard>

    <!-- 导航卡只是各页面标题/描述的聚合：正文页各自可被搜到，这里重复收录会让
         任意页面名都命中首页。与保留区导航同理排除出索引。 -->
    <div class="grid grid-cols-1 min-[900px]:grid-cols-2 gap-4" data-pagefind-ignore="all">
      <KNavCard
        v-for="item in aboutNav"
        :key="item.to"
        :to="item.to"
        :title="item.title"
        :desc="item.desc"
        :trans="item.to === '/trans'" />
    </div>
    <KNavCard
      to="/friends-and-links"
      :title="$t('friends-and-links.title')"
      :desc="$t('friends-and-links.desc')"
      data-pagefind-ignore="all" />
  </AppPage>
</template>
