// 짧은 잡음 두 번으로 "찰-칵" 소리를 만든다.
export function playShutterSound() {
  // 브라우저는 화면을 한 번이라도 터치한 뒤에만 소리를 허용한다.
  if (!navigator.userActivation?.hasBeenActive) {
    return;
  }

  const audio = new AudioContext();
  const buffer = audio.createBuffer(1, Math.round(audio.sampleRate * 0.2), audio.sampleRate);
  const samples = buffer.getChannelData(0);

  for (let index = 0; index < samples.length; index += 1) {
    const time = index / audio.sampleRate;
    const envelope = Math.exp(-time * 90) + (time > 0.09 ? Math.exp(-(time - 0.09) * 60) : 0);

    samples[index] = (Math.random() * 2 - 1) * envelope * 0.6;
  }

  const source = audio.createBufferSource();

  source.buffer = buffer;
  source.connect(audio.destination);
  source.onended = () => void audio.close();
  source.start();
}
