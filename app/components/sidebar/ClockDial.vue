<script setup lang="ts">
// 指针由 CSS 线性动画驱动：每圈时长分别对应 12h / 1h / 1min，
// 用负 animation-delay 把相位对齐到挂载时刻，之后不再逐帧重渲染。
// 减少动态偏好下关闭动画，退回每秒更新一次的整数角度。
const offsets = ref({ hour: 0, minute: 0, second: 0 });
const running = ref(false);

function sync() {
  const d = new Date();
  const seconds = d.getSeconds() + d.getMilliseconds() / 1000;
  offsets.value = {
    hour: (d.getHours() % 12) * 3600 + d.getMinutes() * 60 + seconds,
    minute: d.getMinutes() * 60 + seconds,
    second: seconds,
  };
}

const angles = computed(() => ({
  hour: (offsets.value.hour / 120) % 360,
  minute: (offsets.value.minute / 10) % 360,
  second: offsets.value.second * 6,
}));

let timer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  sync();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    timer = setInterval(sync, 1000);
  } else {
    running.value = true;
  }
});

onUnmounted(() => clearInterval(timer));
</script>

<template>
  <svg
    viewBox="0 0 100 100"
    aria-hidden="true"
    class="dial"
    :class="{ 'is-running': running }"
    :style="{
      '--hour-offset': `${offsets.hour}s`,
      '--minute-offset': `${offsets.minute}s`,
      '--second-offset': `${offsets.second}s`,
    }">
    <circle
      cx="50"
      cy="50"
      r="45"
      fill="none"
      stroke="var(--color-line-strong)"
      stroke-width="1.5" />
    <g class="hand hand-hour" :transform="`rotate(${angles.hour} 50 50)`">
      <line
        x1="50"
        y1="53"
        x2="50"
        y2="27"
        stroke="currentColor"
        stroke-width="3.5"
        stroke-linecap="round" />
    </g>
    <g class="hand hand-minute" :transform="`rotate(${angles.minute} 50 50)`">
      <line
        x1="50"
        y1="55"
        x2="50"
        y2="16"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round" />
    </g>
    <g class="hand hand-second" :transform="`rotate(${angles.second} 50 50)`">
      <line
        x1="50"
        y1="57"
        x2="50"
        y2="12"
        stroke="var(--color-theme)"
        stroke-width="1"
        stroke-linecap="round" />
    </g>
    <circle cx="50" cy="50" r="2" fill="currentColor" />
    <circle cx="50" cy="50" r="1" fill="var(--color-theme)" />
  </svg>
</template>

<style scoped>
.dial.is-running .hand {
  transform-box: view-box;
  transform-origin: 50px 50px;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}

.dial.is-running .hand-hour {
  animation-name: spin;
  animation-duration: 43200s;
  animation-delay: calc(-1 * var(--hour-offset));
}

.dial.is-running .hand-minute {
  animation-name: spin;
  animation-duration: 3600s;
  animation-delay: calc(-1 * var(--minute-offset));
}

.dial.is-running .hand-second {
  animation-name: spin;
  animation-duration: 60s;
  animation-delay: calc(-1 * var(--second-offset));
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}
</style>
