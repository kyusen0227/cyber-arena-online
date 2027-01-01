// 画面が隠れている間も、ホストの試合を止めないための時計（Worker で動かす）
setInterval(() => postMessage(0), 33);
