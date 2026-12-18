import os,re,subprocess,time,sys,xml.etree.ElementTree as ET
adb=os.path.join(os.environ["LOCALAPPDATA"],"Android","Sdk","platform-tools","adb.exe")
pkg="com.rotihai.partner"
def shell(*args):
 return subprocess.check_output([adb,"shell",*args],encoding="utf8",errors="replace")
def tree():
 shell("uiautomator","dump","/data/local/tmp/chef-qa.xml")
 return [n.attrib for n in ET.fromstring(shell("cat","/data/local/tmp/chef-qa.xml")).iter("node") if n.get("package")==pkg]
def find(label,edit=False):
 for i in range(5):
  nodes=tree()
  for n in nodes:
   if edit and n["class"]!="android.widget.EditText":continue
   if (n["text"]==label or n["content-desc"]==label or n["content-desc"].startswith(label+",") or (label=="Password" and n["password"]=="true")):return n
  time.sleep(1)
 raise Exception("Missing "+label+"; Chef UI: "+repr([(n["class"],n["text"],n["content-desc"]) for n in nodes][:30]))
def tap(label,edit=False):
 x,y,X,Y=map(int,re.findall(r"\d+",find(label,edit)["bounds"]));shell("input","tap",str((x+X)//2),str((y+Y)//2))
def fill(label,value):
 tap(label,edit=True);shell("input","text",value)
def check(label):
 find(label);print("observed",label,flush=True)
if __name__=="__main__":
 for arg in sys.argv[1:]:
  if arg.startswith("check="):check(arg[6:])
  elif arg.startswith("tap="):tap(arg[4:])
  elif arg=="login":
   fill("Username","chef");fill("Password","test123");shell("input","keyevent","KEYCODE_BACK");tap("Login to Dashboard")
  elif arg=="snapshot":print([(n["text"],n["content-desc"]) for n in tree() if n["text"] or n["content-desc"]][:50])
