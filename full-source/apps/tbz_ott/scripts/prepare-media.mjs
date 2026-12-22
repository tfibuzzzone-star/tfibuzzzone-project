import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const input = 'media/big-buck-bunny.mp4';
const output = 'media/hls';
const temporary = 'media/hls-building';

function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', ...args], {
    stdio: 'inherit',
  });
  if (result.error || result.status !== 0) {
    throw new Error('FFmpeg failed to prepare the adaptive streams.', { cause: result.error });
  }
}

if (!existsSync(output + '/master.m3u8')) {
  rmSync(temporary, { recursive: true, force: true });
  mkdirSync(temporary, { recursive: true });
  console.log('Encoding 360p and 480p HLS renditions');
  ffmpeg([
    '-i', input,
    '-filter_complex_threads', '2',
    '-filter_complex', '[0:v]split=2[a][b];[a]scale=854:480,setsar=1[v480];[b]scale=640:360,setsar=1[v360]',
    '-map', '[v480]', '-map', '0:a:0', '-map', '[v360]', '-map', '0:a:0',
    '-c:v', 'libx264', '-preset', 'veryfast', '-threads:v', '2',
    '-b:v:0', '850k', '-maxrate:v:0', '950k', '-bufsize:v:0', '1700k',
    '-b:v:1', '390k', '-maxrate:v:1', '470k', '-bufsize:v:1', '780k',
    '-g', '120', '-keyint_min', '120', '-sc_threshold', '0',
    '-c:a', 'aac', '-ac', '2', '-b:a', '96k',
    '-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'vod',
    '-hls_flags', 'independent_segments', '-master_pl_name', 'master.m3u8',
    '-var_stream_map', 'v:0,a:0,name:480p v:1,a:1,name:360p',
    '-hls_segment_filename', temporary + '/%v/segment-%03d.ts', temporary + '/%v/index.m3u8',
  ]);
  renameSync(temporary, output);
}
