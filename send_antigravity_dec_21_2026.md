pyformlang/pyfoma need fixes... github copilot didn't finish the job the best and now i am out of tokens. i am out of codex tokens till mid jan 2027. claude code i have to wait every 5 hours and think pyfoma/pyformlang stuff is too big for it to handle versus just sticking with the experiments folder with small stuff. antigravity i have tokens available 12/21/2026 or so. chatgpt/microsoft copilot/gemini free versions are quite time consuming to deal with as i have to do the test-driven development part myself a ton, though they're good for allowing me to research options faster and sometimes good for reading and interpreting documentation (pyfoma documentation is quite seldom except if you open up the jupyter files of examples though - atypical documentation). even then, the file upload limits exist.

go on order of priorities. #1, #2, #3, then #4.


>>>>>>

(priority #1)

INVESTIGATE and implement if needed for point #2.

#1: rename pyfoma regex to PyFoma-style regex also for consistency on right side and move it up above formal? (done by GitHub copilot)

#2: for pyformlang/pyfoma exports also can we have same latex/typst comment notes and permit import with those python files too? (might be WIP by GitHub copilot - investigate)

#3: rename pyfoma fst export to just pyfoma. also right side export of pyfoma/pyformlang get rid of those since we have pyformlang/pyfoma in exports at bottom already. also rename automaton properties in index.html to machine properties since fst and fsa are different. (done by GitHub copilot)

>>>>>

(priority #2)

ONLY INVESTIGATE THIS. don't implement as it will take up too many tokens.

we prob want to investigate https://fomafst.github.io/pyfomajs/ and possibly rework the canvas to be based on viz.js as pyfoma regex and programming is a strong alternative as pyformlang regex for "(cl|n|s)?e(ve|a)r" is 10 states while on https://fomafst.github.io/pyfomajs/ it is 7 states. additionally it includes the language and alphabet below the diagram. we probably want that option. keep text font and text sizes and circle size and custom options though. also pyfoma/pyformlang export should be Unicode based rather than typst/latex based. furthermore i want to default to pyfoma regex over pyformlang regex since it seems stronger based on that regex.

plus [ab]* a [ab]{5} regex breaks for pyformlang dfa and nfa options. i am so confused why. can you investigate that from backend pyformlang vs pyfoma for that regex? more examples: a(b|c)* regex pyformlang is 5 states while pyfoma it is 2 states for dfa also pyfoma-style regex create as new fsm button is literally broken? probably because GitHub copilot wasn't done. regex hello also is 7 states for pyformlang yet 6 for pyfoma dfa.

regex pyfoma tests u seem to just use https://fomafst.github.io/pyfomajs/ and put /a(b|c)*/ and it works fine there. i don't know how we can match that?

>>>>>

(priority #3)

ONLY INVESTIGATE THIS. don't implement as it will take up too many tokens.

look into native python regex with just the re library. is this worth adding to fsm generation or too time consuming as pyformlang and pyfoma already have their own?

>>>>>>

(priority #4)

ONLY INVESTIGATE THIS. don't implement as it will take up too many tokens.

pynini add soon ask antigravity

ok the third one is pynini generate nfa/dfa/mealy/moore option with pynini (Perl-style) regex as https://www.opengrm.org/twiki/bin/view/GRM/PyniniDocs says its perl

put pynini reference in links also the docs i listed. and add it to formal-language tools at very bottom of page as another bullet,

this doesn't have to be perfect you can say it's WIP as designing weights with these doesn't seem the easiest time-wise currently
