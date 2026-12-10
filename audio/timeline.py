# MV Lyubov Orlova ghost ship picture/sound timeline. DUR is measured voice.wav.
import json, os, wave
FPS=30
_HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(_HERE)
VOICE=os.path.join(ROOT,"voice","voice.wav")
def _voice_dur():
    with wave.open(VOICE,"rb") as w: return w.getnframes()/w.getframerate()
DUR=_voice_dur(); TOTAL=int(round(DUR*FPS)); fr=lambda f:f/FPS
WORDS=json.load(open(os.path.join(ROOT,"voice","words.json"),encoding="utf-8"))
def word_start(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["start"])
def word_end(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["end"])
SENT={0:0.0,1:5.678,2:12.919,3:18.495,4:23.096,5:26.801,6:28.738,7:31.725,8:33.79,9:36.777,10:41.66,11:45.698,12:47.455,13:50.366,14:54.352,15:57.442,16:60.07,17:61.879,18:64.174}
HOOK_END=SENT[1]; SETTING_END=SENT[2]; HOOP=SENT[2]; SLIP=13.926
BURST=SENT[7]; BURST_SENT=SENT[8]; BLAST=SENT[10]; WALL=SENT[11]
GALLONS=SENT[8]; WAVE=SENT[9]; TEA=20.426; WAKE=SENT[16]; SNAP=24.272
DIED2=SENT[18]; LUCKILY=SENT[7]; UNLUCKY=SENT[8]; VAT=SENT[13]; HOOPS=SENT[13]
STRAIN=52.0; BALLOON=SENT[16]; POP=61.5; AFTER=SENT[14]; CENTURY=SENT[18]
THEATRE=SENT[17]; STILL=SENT[18]; END=DUR
QUAKE=24.272  # towline parts: music dead stop
DROPOUT_START=QUAKE; RETURN=SENT[6]; CRASH=SNAP; BOWL_ANALOGY=SENT[13]; LAKE=SENT[16]
SECTIONS=[("hook",0.0,HOOK_END),("setting",HOOK_END,SETTING_END),("action",SETTING_END,QUAKE),("dropout",QUAKE,RETURN),("return",RETURN,BOWL_ANALOGY),("bowl",BOWL_ANALOGY,AFTER),("consequence",AFTER,LAKE),("callback",LAKE,DUR)]
def words(path): return json.load(open(path,encoding="utf-8"))
