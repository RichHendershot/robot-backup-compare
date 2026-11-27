// Entirely fictional controller data, created for learning and interface verification.
export function demoBackups() {
  const common = {
    'README.txt': 'FICTIONAL TRAINING BACKUP\nNot extracted from a robot. Do not run these programs.\n',
    'KRC/R1/Program/home.src': 'DEF HOME_DEMO()\n  ; Fictional reference program\n  HALT\nEND\n',
    'KRC/R1/System/$config.dat': 'DEFDAT $CONFIG\n  DECL INT REVIEW_SAMPLE = 1\nENDDAT\n'
  };
  const a = { ...common,
    'KRC/R1/Program/cell_cycle.src': 'DEF CELL_CYCLE_DEMO()\n  ; Fictional demonstration only\n  DECL INT PART_COUNT\n  PART_COUNT = 0\n  WAIT SEC 1.0\n  PART_COUNT = PART_COUNT + 1\n  HALT\nEND\n',
    'KRC/R1/Program/cell_cycle.dat': 'DEFDAT CELL_CYCLE_DEMO\n  DECL INT TARGET_COUNT = 10\n  DECL REAL SAMPLE_DELAY = 1.0\nENDDAT\n',
    'KRC/R1/Program/old_check.src': 'DEF OLD_CHECK_DEMO()\n  HALT\nEND\n',
    'Config/cell.xml': '<cell name="Training cell">\n  <revision>1</revision>\n  <description>Initial fictional sample</description>\n</cell>\n',
    'Logs/session.log': 'Fictional log\nReview started\n',
    'Config/spacing.txt': 'DEMO_VALUE = 1\n',
    'Config/endings.txt': 'Alpha\r\nBeta\r\n',
    'Data/sample.bin': new Uint8Array([0,1,2,3,4,5])
  };
  const b = { ...common,
    'KRC/R1/Program/cell_cycle.src': 'DEF CELL_CYCLE_DEMO()\n  ; Fictional demonstration only\n  DECL INT PART_COUNT\n  PART_COUNT = 0\n  WAIT SEC 0.5\n  ; Added sample comment\n  PART_COUNT = PART_COUNT + 1\n  HALT\nEND\n',
    'KRC/R1/Program/cell_cycle.dat': 'DEFDAT CELL_CYCLE_DEMO\n  DECL INT TARGET_COUNT = 20\n  DECL REAL SAMPLE_DELAY = 0.5\nENDDAT\n',
    'KRC/R1/Program/new_check.src': 'DEF NEW_CHECK_DEMO()\n  ; Added fictional check\n  HALT\nEND\n',
    'Config/cell.xml': '<cell name="Training cell">\n  <revision>2</revision>\n  <description>Updated fictional sample</description>\n</cell>\n',
    'Logs/session.log': 'Fictional log\nReview started\nReview completed\n',
    'Config/spacing.txt': 'DEMO_VALUE   =   1\n',
    'Config/endings.txt': 'Alpha\nBeta\n',
    'Data/sample.bin': new Uint8Array([0,1,2,7,4,5])
  };
  const ls = '/PROG MAIN\n/ATTR\nCREATE DATE = 26-01-01 TIME = 01:00:00;\n/MN\n1:J P[1] 10% FINE ;\n/POS\nP[1:DEMO]{\nGP1:\nUF : 0, UT : 1, CONFIG : \'N U T, 0, 0, 0\',\nX = 100.000 mm, Y = 200.000 mm, Z = 300.000 mm,\nW = 0.000 deg, P = 90.000 deg, R = 0.000 deg\n};\n/END\n';
  a['FANUC/MAIN.LS']=ls;
  b['FANUC/MAIN.LS']=ls.replace('X = 100.000','X = 125.500').replace('UT : 1','UT : 2').replace('N U T, 0, 0, 0','F U T, 0, 0, 0').replace('10%','15%');
  a['FANUC/TIMESTAMP.LS']=ls;
  b['FANUC/TIMESTAMP.LS']=ls.replace('26-01-01','26-01-02');
  a['KRC/R1/Program/targets.dat']='DEFDAT TARGETS\nDECL E6POS XP1 = {X 100,Y 200,Z 300,A 0,B 0,C 0,S 6,T 35,E1 0}\nDECL FRAME BASE_SAMPLE = {X 0,Y 0,Z 0,A 0,B 0,C 0}\nENDDAT\n';
  b['KRC/R1/Program/targets.dat']=a['KRC/R1/Program/targets.dat'].replace('X 100','X 120').replace('S 6','S 2').replace('X 0','X 10');
  function make(entries) { return new Map(Object.entries(entries).map(([path, text]) => [path, new File([text], path.split('/').pop(), { lastModified: 0 })])); }
  return { a: { map: make(a), name: 'Training robot · Baseline' }, b: { map: make(b), name: 'Training robot · Candidate' } };
}
