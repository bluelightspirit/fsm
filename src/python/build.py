#!/usr/bin/env python3

import os, time, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SOURCE_DIR = os.path.join(ROOT, "src")
OUTPUT_FILE = os.path.join(ROOT, "www", "fsm.js")

def sources():
	return [os.path.join(base, f) for base, _folders, files in os.walk(SOURCE_DIR) for f in sorted(files) if f.endswith('.js')]

def build():
	data = '\n'.join(open(file, 'r', encoding='utf-8').read() for file in sources())
	with open(OUTPUT_FILE, 'w', encoding='utf-8', newline='\n') as f:
		f.write(data)
	print('built %s (%u bytes)' % (os.path.relpath(OUTPUT_FILE, ROOT), len(data)))

def stat():
	return [os.stat(file).st_mtime for file in sources()]

def monitor():
	a = stat()
	while True:
		time.sleep(0.5)
		b = stat()
		if a != b:
			a = b
			build()

if __name__ == '__main__':
	build()
	if '--watch' in sys.argv:
		monitor()
