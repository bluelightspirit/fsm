**most recent prompt to antigravity was this on Dec 21, 2026:**

to address your answers of priorities:

#2: yes you can setup dot export through 2 ways. pyfoma way and pyformlang way. i don't like the auto layout preview option. i want by default for latex/typst/png/svg and dot an option to include the alphabet/language caption below diagram or you can just move it around wherever u want click and drag just like states are with some checkmark at the bottom?
#3: ok whatever then
#4: idk why non-native vs native exactly matter anymore
#5: work on #2 first, don't work on this in this prompt.

also:

i feel like there should be an option to match pyfoma.js and have options to show the alphabet language accepted in the image. or maybe regex itself option too.
also converting the dfa/nfa generated to regex suck. for example i can input "(cl|n|s)?e(ve|a)r" pyfoma-style regex, generate a DFA, and i get (ea|(n|s|cl)ea)r|(ev|(n|s|cl)ev)er pyformlang-style regex for some reason? pyfoma style is "(ea|(n|s|cl)ea)r|(ev|(n|s|cl)ev)er" - why doesn't it replicate to what i generated it as?

pyfoma has weight options in pyfoma.js - yet we don't have a set up weight-based machine option for pyfoma? could we have some toggle for enable pyfoma-based weights or not? 

furthermore, for showing CFGs, i think pyfoma and pyformlang have their own ways, so give 2 buttons for each option? i think the default is right-linear brute force so that can be the third option?

(this was WIP then got yoinked by running out of antigravity credits above)

"H>" = high priority and likely easy for some LLM or me to do

H> new: \setmathfont{} in LaTeX export is not used even though the exporter lets you select a text font? can you fix that?

new: convert cfg to regex and dfa/nfa/mealy/moore option investigate?

new: could you put the lean 4 test cases you did in the tests folder please? it's pypantograph-based right? just making sure.

H> new: text font size seems to be broken. it's 15 in exports even though it says 20 by default...?

new: we use tylax and its not in requirements.txt. also pypantograph i feel should be i requirements.txt also now.

new: weighted option on export should disable or note pyformlang and other python-regular grammar based exports that isn't pyfoma won't be weighted? it depends if pynini/pyformlang/automata_lib support them (i don't think they do)

H> new: shouldn't $'s be mandated in latex and typst for symbols?

new: shouldn't we use [pylatexenc](https://github.com/phfaist/pylatexenc) to convert latex to unicode? we should have typst to latex set up fine through tylax already. then, we convert that to respective backends of pynini/pyfoma/pyformlang/lean 4/automata-lib? not sure if through native latex or typst itself is best instead though. i believe latex/typst has ways to get the unicode out natively of all symbols too alternatively?

new: pyformlang has PythonRegex (not textbook-based) and Regex (textbook-based), yet we don't note this when importing/exporting regex??? https://pyformlang.readthedocs.io/en/latest/modules/regular_expression.html

new: do we want to add cubic complexity and SCFG stuff at https://www.openfst.org/twiki/pub/FST/PdtExtension/ciaa12.pdf as part of pynini???

new: XState is the most starred FSM repository and seems to have SCXML compatability alongside actors/spawning/inspection tooling per https://github.com/ifandelse/machina.js#machina-vs-xstate and https://github.com/topics/fsm as of Dec 27, 2026. The other special ones I see have async or support robotics stuff or go into different state machines like HFSMs. However, hierarchial state machines aren't type 3 grammar... XD. HFSMs are though. I don't see the point of trying to switch off PyFoma/Pyformlang EXCEPT for XState (mega famous) or for other state machines like HSMs that much.

H> new: importing files seems to not change the alphabet at the top right of machine properties. can this be fixed?

>>>

**below is priority list**

>>>>

fsm gen notes

make priority lsit of these...
	its prob latex/typst integration labels first, then graphviz/dot file, then snapping arrows

delete for mac (maybe)
	https://github.com/pranaygp/fsm/commits/master
	https://github.com/sal2701/fsm/commits/master

UI: too much text on right side machine properties instead of features - this belongs in the bottom more than the right side. furthermore the info there may be outdated... verify that. also i don't see "Show PyFoma-style regex" even though we implemented that? CFG pyfoma too. (YES!)

X> FSTs export pyfoma (YES!)
	https://verbs.colorado.edu/~mahu0110/fsmdesign/ from https://mhulden.github.io/pyfoma/get_started.html

FST pyfoma regex (YES!)
	(cl|n|s)?e(ve|a)r regex is screwed up rn for mealy/moore... >_>

remove "$" dependency typst/latex labels but say optional? (yes!)

X> export to lean 4, import lean 4, and show lean 4 style regex/cfg. (YES!)

setup examples from pyfoma/pyformalng/pyfini/other docs (YES!)
	> maybe make some button of generating fsm examples on left side? just like how https://fomafst.github.io/pyfomajs/ is
	https://github.com/mhulden/pyfoma/blob/main/docs/get_started.rst
	https://cs.lmu.edu/~ray/notes/regex/

2 column formatted margins IEEE conference (definitely)
	after the yes' do this.

make macro for chatgpt copy pasting (definitely) - oculix image detect > jitbit prob? or is tampermonkey better? eh that path requires codex prob
	wsl setup marco tooo.. like get back to intended place
	airtest exists but i'd have to make an account on a chinese platform. IDK. too tired to think lol

bridge pyformlang FST with indexed grammer (maybe later)
	 Besides, we offer an intersection function to intersect a finite-state transducer with an indexed grammar.
	https://pyformlang.readthedocs.io/en/latest/usage.html#regex-and-finite-automaton

json import (why?)
	https://github.com/pranaygp/fsm/commits/master
	https://github.com/JonathanRaiman/fsm/commits/master
	https://github.com/luckydonald-forks/fsm
	https://github.com/Arash1381-y/fsmNinja
	https://github.com/ematsa/fsm
	https://github.com/elganlewis/fsm

custom circle radius; custom colors; custom arrow sizes; custom diagram scale (later prob)
	https://github.com/elganlewis/fsm

"->" is arrow (why?)
	https://github.com/ematsa/fsm

multi-select (YES!)
	https://github.com/Cjumamil/fsm/commits/master

diff epsilon with \e? (prob not)
	https://github.com/nemkin/fsm

latex/typst integration labels (YES!)
	https://github.com/paavohuhtala/fsm/commits/master
		braces/emptyset/ascii arrows latex (probably want for more latex/typst integration)
	https://raredrops.github.io/fsm/public/index.html
		\cup and other common ones latex
	https://formalsketch.github.io/ or https://github.com/formalsketch/formalsketch.github.io and https://devpost.com/software/formalsketch
		too many as well as simulate/exaples features (good end goal tbh)	
	https://qwinsi.github.io/tex2typst-webapp/cheat-sheet.html
		this is just a giant list.
	Unicode references in localhost:8000 also are helpful for this

snapping arrows (prob should just ask codex/antigravity to fix arrow management xd - 3 points is dumb and it prob knows a better way around it than claude did)
	https://github.com/JonathanRaiman/fsm/commit/75ea9f159017502d4da830333d0dfca99f13c7cd

graphviz/dot file :o (pyformlang supports network for this)
	https://github.com/tyilo/fsm/commits/master

multiline labels (prob want)
	https://github.com/luckydonald-forks/fsm

prob want dropdown arrow we currently have for typst/latex import to be a button like import from json for typst/latex
	json import why not at this point... yes i don't want it but whatever i guess... (prob jk for now - not a priority since i have to bruteforce locations for that)

redo/undo (prob have already - on testing yep. idk if in instructions tho - nvm it is xd)
	https://github.com/luckydonald-forks/fsm

custom canvas size (already have kinda)
	https://github.com/fauzikliman/fsm to https://fauzikliman.github.io/fsm/
	the main part here is to have support for presentation sizes - going left-to-right option rather than up-to-down like this is.
	presentations have more rules though - IEEE based is 28 size text font.

bidirectional arrows? when 2 states connect obth ways second arrow auto cruves to stay distinct
	https://github.com/jaysprogram/fsm

link pyformlang with coordinates and networkx op?? (later)
	
we prob want typst/latex/lean 4 label options for the fsm gen

macos delete action (later)
	https://github.com/Ehsan200/fsmNinja
	https://github.com/Ehsan200/fsmNinja/commit/a7e9219e48b5513638160ef30b4e81246dd5d6e5

citing dependencies IEEE/chicago styles mixed in with sample FSA and FST in typst and latex for example stuff? (later)

wsl
cd ~/formlang-lean-bridge-expanded/formlang-lean-bridge
	
