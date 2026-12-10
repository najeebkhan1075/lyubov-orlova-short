# MV Lyubov Orlova ghost ship - soundtrack cue sheet

Voice = `voice/voice.wav` (avocado_v2:vdc_3756, speed 135, atempo 1.08), gain only. Music +3 dB standard section targets (ducked -3 dB under speech), SFX events -6 dB under naive level, ambience beds unreduced. Music dead stop on the towline parting (24.27 s).
Master mix.wav: -14.1 LUFS integrated, true peak -1.3 dBFS (ebur128 verified; spec -14 LUFS / -1.2 dBTP), 66.803 s, 48 kHz stereo 24-bit. Lean render: render_cache.py + lean_mix.py + ffmpeg gain/limiter.

Music cues: 13 sections. SFX cues: 23.

| t (s) | frame | name | description | kind | naive | applied |
|---|---|---|---|---|---|---|
| 0.00 | 0 | amb_farm | sea air: breeze, gulls, water (hook-setting) | bed | -29 | -29.0 |
| 1.09 | 33 | bell_knock | rescue bell knocks on the hull (hook) | event | -8 | -14.0 |
| 5.68 | 170 | family_murmur | Antarctic cruise deck murmur + gulls | event | -10 | -16.0 |
| 13.93 | 418 | warning_clank | seized: dock chain clank | event | -7 | -13.0 |
| 20.43 | 613 | cat_bell | sold for scrap: gentle dock bell | event | -16 | -22.0 |
| 24.27 | 728 | amb_blast | storm held-breath bed (towline parted) | bed | -18 | -18.0 |
| 24.27 | 728 | impact_boom | towline parts: snap thud, then quiet | event | -12 | -18.0 |
| 28.74 | 862 | amb_farm2 | open Atlantic air returns | bed | -30 | -30.0 |
| 31.73 | 952 | release_clank | luckily: rescue vessel horn + chain | event | -10 | -16.0 |
| 33.79 | 1014 | doors_smash | unluckily: tow cut loose, cable splash | event | -5 | -11.0 |
| 36.78 | 1103 | fall_whistle | drifting northeast: wind whoosh + bell | event | -6 | -12.0 |
| 41.66 | 1250 | exploded_hit | spotted near Ireland: distant ship bell | event | -6 | -12.0 |
| 45.70 | 1371 | house_wreck | beacon: buoy bell clink | event | -5 | -11.0 |
| 50.37 | 1511 | squeeze_creak | trolley analogy: trolley wheel creak | event | -9 | -15.0 |
| 52.00 | 1560 | hands_strain | currents choose the turn: creak + whoosh | event | -10 | -16.0 |
| 54.35 | 1631 | survived_clank | tabloids: paper rustle clinks | event | -11 | -17.0 |
| 60.07 | 1802 | chickens_gone | wreck never found: fading sea air | event | -13 | -19.0 |
| 60.07 | 1802 | empty_swell | relief swell as rumour fades | event | -10 | -16.0 |
| 61.50 | 1845 | empty_pop | debunked: soft pop | event | -5 | -11.0 |
| 61.88 | 1856 | crater_steps | calm deck steps, callback | event | -16 | -22.0 |
| 62.68 | 1880 | theatre_step | quiet deck step 2/3 in callback | event | -16 | -22.0 |
| 63.48 | 1904 | theatre_step | quiet deck step 3/3 in callback | event | -16 | -22.0 |
| 65.90 | 1977 | final_chime | soft triangle chime on the final chord | event | -12 | -18.0 |
