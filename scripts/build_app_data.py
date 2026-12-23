#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the 2.0.2 occupation database from official entries plus new/platform jobs."""
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "official_raw.json"
DATA = ROOT / "data"

RIASEC = ["R", "I", "A", "S", "E", "C"]
TALENT = ["logic", "hands", "creative", "express", "empathy", "execute"]
STYLE = ["analytical", "creative", "social", "leadership", "structured", "hands", "detail", "outdoor", "risk", "care"]

MAJOR_NAMES = {
    1: "党的机关、国家机关、群众团体和社会组织、企事业单位负责人",
    2: "专业技术人员",
    3: "办事人员和有关人员",
    4: "社会生产服务和生活服务人员",
    5: "农、林、牧、渔业生产及辅助人员",
    6: "生产制造及有关人员",
    7: "军队人员",
    8: "不便分类的其他从业人员",
}

# Base profiles: [R, I, A, S, E, C]
RIASEC_BASE = {
    1: [20, 30, 20, 60, 82, 62],
    2: [28, 82, 42, 40, 42, 62],
    3: [20, 40, 20, 55, 50, 82],
    4: [38, 30, 42, 82, 62, 50],
    5: [82, 50, 20, 30, 20, 42],
    6: [86, 40, 15, 20, 20, 52],
    7: [70, 30, 10, 40, 60, 62],
    8: [40, 40, 30, 40, 40, 40],
}
# [logic, hands, creative, express, empathy, execute]
TALENT_BASE = {
    1: [62, 30, 30, 76, 60, 82],
    2: [82, 42, 50, 56, 46, 66],
    3: [60, 35, 30, 60, 55, 76],
    4: [40, 55, 45, 70, 76, 60],
    5: [45, 82, 30, 35, 40, 72],
    6: [50, 86, 30, 30, 30, 76],
    7: [50, 62, 20, 50, 40, 90],
    8: [45, 45, 40, 45, 45, 50],
}
# [analytical, creative, social, leadership, structured, hands, detail, outdoor, risk, care]
STYLE_BASE = {
    1: [62, 30, 70, 86, 70, 20, 50, 20, 70, 30],
    2: [86, 45, 45, 40, 66, 30, 72, 20, 35, 25],
    3: [55, 20, 55, 45, 86, 20, 76, 10, 25, 30],
    4: [35, 35, 86, 55, 50, 50, 45, 30, 45, 70],
    5: [40, 20, 30, 30, 55, 90, 50, 86, 30, 25],
    6: [40, 15, 20, 25, 70, 96, 60, 60, 25, 15],
    7: [40, 10, 45, 70, 80, 60, 50, 70, 40, 30],
    8: [40, 30, 40, 40, 40, 40, 40, 40, 40, 40],
}
DEMAND_BASE = {1: 58, 2: 70, 3: 55, 4: 66, 5: 50, 6: 56, 7: 50, 8: 38}
AUTOMATION_BASE = {1: 20, 2: 35, 3: 70, 4: 45, 5: 55, 6: 65, 7: 30, 8: 50}

NEW_JOBS = [
    # 2024
    {"name": "生物工程技术人员", "major": 2, "tags": ["新职业", "技术", "生物"], "definition": "从事生物工程产品、工艺、装备的研究、开发、设计、检测和技术服务的人员。", "tasks": ["研究生物工程产品与工艺，设计实验或生产方案", "开展菌种、细胞、酶等生物体系的构建、培养与优化", "记录、分析实验或生产数据，编写技术报告"], "demand": 82, "automation": 30, "entry": 3, "education": 4},
    {"name": "口腔卫生技师", "major": 2, "tags": ["新职业", "健康", "照护"], "definition": "在口腔医疗机构中，从事口腔卫生指导、口腔疾病预防和辅助治疗的人员。", "tasks": ["进行口腔健康检查、记录和卫生指导", "开展洁治、涂氟、窝沟封闭等预防性操作", "配合医生完成口腔治疗前的准备和后续随访"], "demand": 86, "automation": 18, "entry": 3, "education": 3},
    {"name": "网络安全等级保护测评师", "major": 2, "tags": ["新职业", "数字", "安全"], "definition": "从事网络安全等级保护测评、风险评估和安全整改建议的人员。", "tasks": ["依据等级保护标准，制定测评方案", "开展现场测评、漏洞验证和风险分析", "编写测评报告，提出整改建议并跟踪复核"], "demand": 88, "automation": 22, "entry": 3, "education": 4},
    {"name": "云网智能运维员", "major": 2, "tags": ["新职业", "数字", "云网"], "definition": "从事云网基础设施的智能监控、故障诊断、自动化运维的人员。", "tasks": ["监控云网资源、链路和业务运行状态", "使用自动化工具定位、处理常见故障", "编写运维脚本、操作手册和故障复盘"], "demand": 86, "automation": 38, "entry": 3, "education": 3},
    {"name": "生成式人工智能系统应用员", "major": 2, "tags": ["新职业", "数字", "人工智能"], "definition": "从事生成式人工智能系统选型、部署、调优和业务应用的人员。", "tasks": ["梳理业务场景，选择适合的生成式人工智能工具或模型", "设计提示词、知识库和业务流程，完成系统配置", "评估输出质量、安全性和稳定性，持续调优"], "demand": 92, "automation": 28, "entry": 3, "education": 4},
    {"name": "工业互联网运维员", "major": 2, "tags": ["新职业", "数字", "工业"], "definition": "从事工业互联网平台、网络、设备和数据采集系统运维的人员。", "tasks": ["维护工业网络、边缘设备和平台连接", "采集、校验工业数据，处理异常和断点", "配合生产部门排查系统故障，编写运维记录"], "demand": 84, "automation": 40, "entry": 3, "education": 3},
    {"name": "智能网联汽车测试员", "major": 2, "tags": ["新职业", "数字", "汽车"], "definition": "从事智能网联汽车整车、系统和道路场景测试的人员。", "tasks": ["搭建测试场景，准备测试设备和数据记录工具", "执行自动驾驶、车联网和座舱功能测试", "记录问题、复现故障并输出测试报告"], "demand": 86, "automation": 35, "entry": 3, "education": 3},
    {"name": "有色金属现货交易员", "major": 2, "tags": ["新职业", "贸易", "金融"], "definition": "从事有色金属现货采购、销售、套期保值和客户服务的人员。", "tasks": ["跟踪有色金属现货价格、库存和供需信息", "开发、维护客户，完成采购或销售交易", "整理合同、结算和风险记录，控制交易风险"], "demand": 72, "automation": 42, "entry": 3, "education": 4},
    {"name": "用户增长运营师", "major": 2, "tags": ["新职业", "数字", "运营"], "definition": "从事用户拉新、激活、留存和转化策略设计的人员。", "tasks": ["分析用户分层、渠道和转化数据", "设计拉新、促活和留存活动，配置运营工具", "复盘活动效果，持续优化增长策略"], "demand": 88, "automation": 45, "entry": 2, "education": 3},
    {"name": "会展搭建师", "major": 4, "tags": ["新职业", "服务", "会展"], "definition": "从事会展展台、空间和活动场景搭建、拆除与现场维护的人员。", "tasks": ["按设计图纸准备材料、工具和搭建方案", "完成展台、灯光、背景和陈列搭建", "现场巡检、处理突发问题并按要求拆除"], "demand": 72, "automation": 30, "entry": 1, "education": 2},
    {"name": "文创产品策划运营师", "major": 2, "tags": ["新职业", "文创", "运营"], "definition": "从事文创产品策划、设计转化、品牌传播和销售运营的人员。", "tasks": ["挖掘文化元素，策划文创产品主题和系列", "对接设计、生产和渠道，推进产品落地", "策划上新、内容和活动，跟踪销售与反馈"], "demand": 78, "automation": 35, "entry": 2, "education": 3},
    {"name": "储能电站运维管理员", "major": 2, "tags": ["新职业", "绿色", "能源"], "definition": "从事储能电站设备运行、维护、安全管理和故障处理的人员。", "tasks": ["监控电池、变流器和消防系统运行状态", "执行巡检、保养和故障处理", "记录运行数据，配合安全演练和应急处置"], "demand": 90, "automation": 42, "entry": 3, "education": 3},
    {"name": "电能质量管理员", "major": 2, "tags": ["新职业", "绿色", "电力"], "definition": "从事电能质量监测、分析和治理的人员。", "tasks": ["部署和維護电能质量监测装置", "分析电压、谐波、闪变等指标异常", "提出治理方案并跟踪整改效果"], "demand": 78, "automation": 40, "entry": 3, "education": 3},
    {"name": "版权经纪人", "major": 2, "tags": ["新职业", "文创", "法律"], "definition": "从事版权登记、授权、交易和维权服务的人员。", "tasks": ["梳理作品版权归属，办理登记和合同手续", "对接出版、影视、平台等授权渠道", "跟踪授权使用情况，协助处理侵权纠纷"], "demand": 70, "automation": 30, "entry": 3, "education": 4},
    {"name": "网络主播", "major": 4, "tags": ["新职业", "平台", "传媒"], "definition": "在互联网平台从事直播内容生产、互动和商品推介的人员。", "tasks": ["策划直播主题、脚本和互动环节", "按计划完成直播，维护直播间秩序", "复盘数据、优化内容和选品"], "demand": 86, "automation": 25, "entry": 1, "education": 1},
    {"name": "滑雪巡救员", "major": 4, "tags": ["新职业", "体育", "安全"], "definition": "在滑雪场所从事雪道巡查、安全提示和事故救援的人员。", "tasks": ["巡查雪道、缆车和防护设施", "提示滑雪者遵守安全规则，处理一般纠纷", "参与伤员救助、转运和应急演练"], "demand": 68, "automation": 10, "entry": 1, "education": 2},
    {"name": "氢基直接还原炼铁工", "major": 6, "tags": ["新职业", "绿色", "制造"], "definition": "操作氢基直接还原炼铁设备，完成原料准备、还原和产品处理的人员。", "tasks": ["监控氢基还原炉和配套系统运行", "调整工艺参数，处理异常工况", "记录生产数据，执行安全和环保规程"], "demand": 82, "automation": 55, "entry": 2, "education": 2},
    {"name": "智能制造系统运维员", "major": 6, "tags": ["新职业", "数字", "制造"], "definition": "从事智能制造产线、设备和信息系统运维的人员。", "tasks": ["巡检自动化产线、机器人和检测设备", "处理设备联网、数据采集和系统报警", "配合工艺、生产部门完成预防性维护"], "demand": 88, "automation": 45, "entry": 2, "education": 3},
    {"name": "智能网联汽车装调运维员", "major": 6, "tags": ["新职业", "数字", "汽车"], "definition": "从事智能网联汽车整车和系统装配、调试、运维的人员。", "tasks": ["按工艺完成传感器、控制器和线束装配", "调试车辆网络、辅助驾驶和座舱功能", "诊断、排除常见故障并记录"], "demand": 86, "automation": 45, "entry": 2, "education": 2},
    # 2025
    {"name": "检验检测管理工程技术人员", "major": 2, "tags": ["新职业", "技术", "管理"], "definition": "从事检验检测机构质量管理、技术管理和业务运营的人员。", "tasks": ["建立和维护检验检测质量体系", "审核检测方案、报告和原始记录", "组织能力验证、设备管理和人员培训"], "demand": 80, "automation": 30, "entry": 3, "education": 4},
    {"name": "养老服务师", "major": 4, "tags": ["新职业", "照护", "养老"], "definition": "从事老年人生活照料、健康支持、活动组织和照护方案制定的人员。", "tasks": ["评估老年人生活自理能力和照护需求", "制定并执行日常照护、康复和活动计划", "与家属、医护人员沟通，记录服务情况"], "demand": 92, "automation": 15, "entry": 1, "education": 2},
    {"name": "跨境电商运营管理师", "major": 2, "tags": ["新职业", "数字", "电商"], "definition": "从事跨境电商店铺、商品、流量和供应链运营管理的人员。", "tasks": ["分析海外市场需求，规划店铺和商品结构", "组织选品、上架、定价和营销活动", "跟踪订单、物流和售后，优化运营指标"], "demand": 88, "automation": 42, "entry": 2, "education": 3},
    {"name": "无人机群飞行规划员", "major": 2, "tags": ["新职业", "数字", "低空"], "definition": "从事无人机集群任务规划、航线设计和飞行组织的人员。", "tasks": ["根据任务需求设计无人机集群航线和分工", "检查空域、气象、设备和安全条件", "监控飞行过程，处理异常并复盘任务"], "demand": 86, "automation": 35, "entry": 3, "education": 3},
    {"name": "装修管家", "major": 4, "tags": ["新职业", "服务", "家装"], "definition": "为家装项目提供进度、材料、施工和交付协调服务的人员。", "tasks": ["对接业主需求，制定装修节点计划", "协调设计、施工、材料和服务商", "巡检工地、控制进度和质量，组织交付"], "demand": 78, "automation": 20, "entry": 1, "education": 2},
    {"name": "工伤预防咨询师", "major": 2, "tags": ["新职业", "安全", "咨询"], "definition": "从事工伤风险辨识、预防方案设计和培训的人员。", "tasks": ["辨识工作场所事故和职业病风险", "制定工伤预防、整改和培训方案", "跟踪整改效果，整理评估报告"], "demand": 72, "automation": 20, "entry": 3, "education": 4},
    {"name": "电子电路设计师", "major": 2, "tags": ["新职业", "数字", "电子"], "definition": "从事电子电路原理设计、版图设计和调试的人员。", "tasks": ["根据产品需求设计电路原理图和器件选型", "完成PCB布局布线、仿真和可制造性检查", "调试样机、分析问题并输出设计文档"], "demand": 86, "automation": 30, "entry": 3, "education": 4},
    {"name": "室内环境治理员", "major": 4, "tags": ["新职业", "绿色", "服务"], "definition": "从事室内空气、异味和污染治理服务的人员。", "tasks": ["检测室内空气质量，判断污染来源", "制定并实施治理方案", "复检治理效果，向客户说明维护方法"], "demand": 76, "automation": 15, "entry": 1, "education": 2},
    {"name": "家政服务经理人", "major": 4, "tags": ["新职业", "服务", "管理"], "definition": "从事家政服务人员管理、客户匹配和服务质量控制的人员。", "tasks": ["了解客户需求，匹配家政服务人员", "制定服务标准，组织培训和考核", "处理投诉、回访和 service 质量改进"], "demand": 82, "automation": 30, "entry": 2, "education": 2},
    {"name": "电力可靠性管理员", "major": 2, "tags": ["新职业", "绿色", "电力"], "definition": "从事电力系统可靠性统计、分析和提升的人员。", "tasks": ["收集发电、输配电和用户侧可靠性数据", "分析停电、故障和薄弱环节", "制定可靠性提升措施并跟踪评估"], "demand": 76, "automation": 35, "entry": 3, "education": 4},
    {"name": "电力聚合运营员", "major": 2, "tags": ["新职业", "绿色", "电力"], "definition": "从事分布式能源、储能和可调负荷聚合运营的人员。", "tasks": ["聚合分布式光伏、储能和可调负荷资源", "参与电力市场交易和需求响应", "监控运行数据，优化调度策略"], "demand": 80, "automation": 45, "entry": 3, "education": 3},
    {"name": "农村集体经济经理人", "major": 1, "tags": ["新职业", "乡村", "管理"], "definition": "从事农村集体经济组织经营、资产管理和产业项目运营的人员。", "tasks": ["盘活集体资产，制定经营和分配方案", "对接产业项目、合作方和政策资源", "管理财务、合同和风险，向成员公开经营情况"], "demand": 75, "automation": 20, "entry": 3, "education": 3},
    {"name": "代用茶加工工", "major": 6, "tags": ["新职业", "制造", "食品"], "definition": "从事代用茶原料处理、拼配、加工和包装的人员。", "tasks": ["验收、清洗和预处理代用茶原料", "按配方完成拼配、干燥和杀菌", "控制加工参数，完成包装和记录"], "demand": 66, "automation": 55, "entry": 1, "education": 1},
    {"name": "咖啡加工工", "major": 6, "tags": ["新职业", "制造", "食品"], "definition": "从事咖啡豆烘焙、研磨、拼配和包装的人员。", "tasks": ["验收咖啡生豆，记录产地和品质", "操作烘焙设备，控制烘焙曲线", "完成研磨、拼配、包装和品质记录"], "demand": 72, "automation": 45, "entry": 1, "education": 1},
    {"name": "碳纤维制品成型制作工", "major": 6, "tags": ["新职业", "制造", "新材料"], "definition": "从事碳纤维预浸料铺层、成型、固化和修整的人员。", "tasks": ["按工艺裁剪、铺贴碳纤维预浸料", "操作模具、热压罐或成型设备", "检查制品缺陷，完成修整和记录"], "demand": 80, "automation": 50, "entry": 2, "education": 2},
    {"name": "铁氧体磁体制造工", "major": 6, "tags": ["新职业", "制造", "电子"], "definition": "从事铁氧体磁体配料、成型、烧结和加工的人员。", "tasks": ["按配方完成原料称量、混合和造粒", "操作压机、烧结炉等设备", "检测磁体尺寸和性能，记录工艺参数"], "demand": 72, "automation": 55, "entry": 1, "education": 1},
    {"name": "钢结构装配工", "major": 6, "tags": ["新职业", "制造", "建筑"], "definition": "从事钢结构构件组装、连接和安装的人员。", "tasks": ["识读图纸，准备构件和连接材料", "完成钢结构拼装、螺栓连接或焊接", "检查尺寸、垂直度和安全防护"], "demand": 82, "automation": 40, "entry": 2, "education": 2},
]

# (name, major, tags, service, demand, automation)
PLATFORM_JOBS = [
    ("外卖骑手", 4, ["平台", "生活服务"], "按订单取餐并准时送达", 85, 15),
    ("网约车司机", 4, ["平台", "交通"], "接送乘客并保障行程服务", 78, 25),
    ("代驾司机", 4, ["平台", "交通"], "为车主提供临时驾驶服务", 72, 20),
    ("跑腿代办", 4, ["平台", "生活服务"], "同城取送、排队和代办", 74, 25),
    ("同城配送员", 4, ["平台", "物流"], "同城货物取送", 76, 30),
    ("快递员", 4, ["物流"], "派送和揽收快递", 80, 35),
    ("快递驿站站长", 4, ["物流", "小店"], "快递驿站日常运营", 70, 30),
    ("仓储分拣员", 6, ["物流", "制造"], "仓库收货、分拣和打包", 68, 65),
    ("货运司机", 6, ["物流", "交通"], "货物运输", 72, 30),
    ("搬家师傅", 4, ["生活服务"], "居民和商户搬家搬运", 66, 25),
    ("家电清洗师", 4, ["生活服务", "技能"], "空调、洗衣机等家电清洗", 72, 20),
    ("上门维修师", 4, ["生活服务", "技能"], "水电、家电和门窗维修", 75, 20),
    ("管道疏通师", 4, ["生活服务", "技能"], "下水道和管道疏通", 62, 15),
    ("开锁师傅", 4, ["生活服务", "技能"], "开锁、换锁和门锁维护", 60, 10),
    ("家政保洁师", 4, ["生活服务"], "家庭日常保洁", 78, 20),
    ("整理收纳师", 4, ["生活服务", "新消费"], "家庭空间整理和收纳", 70, 10),
    ("月嫂", 4, ["生活服务", "照护"], "产妇和新生儿照护", 80, 10),
    ("育儿嫂", 4, ["生活服务", "照护"], "婴幼儿日常照护", 78, 10),
    ("养老护理员", 4, ["生活服务", "照护"], "老年人生活照料", 88, 15),
    ("医院陪护员", 4, ["生活服务", "照护"], "住院病人陪护", 72, 15),
    ("助浴师", 4, ["生活服务", "照护"], "上门助浴和身体清洁", 62, 10),
    ("上门厨师", 4, ["生活服务", "餐饮"], "上门做菜和宴席服务", 64, 10),
    ("私厨", 4, ["餐饮", "自由职业"], "定制菜品和私宴服务", 62, 10),
    ("咖啡师", 4, ["餐饮", "技能"], "咖啡制作和门店服务", 74, 25),
    ("调酒师", 4, ["餐饮", "技能"], "酒水调制和吧台服务", 62, 20),
    ("烘焙师", 4, ["餐饮", "技能"], "面包、蛋糕和点心制作", 72, 25),
    ("宠物美容师", 4, ["生活服务", "宠物"], "宠物洗护和造型", 76, 15),
    ("宠物寄养师", 4, ["生活服务", "宠物"], "宠物寄养和日常照护", 70, 10),
    ("宠物行为训练师", 4, ["生活服务", "宠物"], "宠物行为训练和纠正", 68, 10),
    ("宠物殡葬师", 4, ["生活服务", "宠物"], "宠物告别和殡葬服务", 60, 5),
    ("宠物摄影师", 2, ["文创", "宠物"], "宠物主题摄影", 62, 15),
    ("花艺师", 2, ["文创", "生活美学"], "花艺设计和花束制作", 66, 20),
    ("茶艺师", 4, ["生活服务", "文化"], "茶艺展示和茶事服务", 58, 15),
    ("香道师", 4, ["生活服务", "文化"], "香道体验和香品服务", 52, 10),
    ("调香师", 2, ["文创", "美妆"], "香气设计和香氛产品开发", 60, 20),
    ("手作店主", 4, ["文创", "小店"], "手作产品制作和销售", 58, 15),
    ("陶艺师", 2, ["文创", "手作"], "陶艺创作和教学", 58, 15),
    ("木工", 6, ["手作", "制造"], "木制品制作和安装", 64, 35),
    ("皮具师", 6, ["手作", "制造"], "皮具制作和修复", 56, 25),
    ("珠宝鉴定师", 2, ["专业服务", "鉴定"], "珠宝玉石鉴定", 62, 20),
    ("二手奢侈品鉴定师", 2, ["专业服务", "鉴定"], "二手奢侈品真伪鉴定", 66, 20),
    ("球鞋鉴定师", 2, ["专业服务", "鉴定"], "球鞋真伪鉴定", 58, 25),
    ("古着买手", 2, ["零售", "时尚"], "古着选品和采购", 52, 15),
    ("买手", 2, ["零售", "时尚"], "商品选品和采购", 68, 25),
    ("陈列师", 2, ["零售", "时尚"], "店铺陈列和视觉呈现", 60, 20),
    ("搭配师", 2, ["时尚", "形象"], "服装搭配和形象建议", 62, 15),
    ("化妆师", 4, ["美业", "技能"], "化妆造型", 74, 10),
    ("美甲师", 4, ["美业", "技能"], "美甲和手部护理", 72, 10),
    ("美睫师", 4, ["美业", "技能"], "美睫和眼部护理", 68, 10),
    ("纹绣师", 4, ["美业", "技能"], "纹眉、纹眼线等", 66, 10),
    ("理发师", 4, ["美业", "技能"], "剪发、烫染和造型", 80, 10),
    ("健身教练", 4, ["体育", "健康"], "健身训练指导", 78, 10),
    ("瑜伽教练", 4, ["体育", "健康"], "瑜伽课程教学", 70, 10),
    ("游泳教练", 4, ["体育", "培训"], "游泳教学", 66, 5),
    ("攀岩教练", 4, ["体育", "户外"], "攀岩教学和安全保护", 56, 5),
    ("滑雪教练", 4, ["体育", "户外"], "滑雪教学", 60, 5),
    ("潜水教练", 4, ["体育", "户外"], "潜水教学", 52, 5),
    ("户外领队", 4, ["旅游", "户外"], "户外活动带队", 62, 5),
    ("研学导师", 4, ["教育", "旅游"], "研学活动带领", 70, 10),
    ("营地导师", 4, ["教育", "户外"], "营地活动带领", 62, 5),
    ("自然教育师", 4, ["教育", "环保"], "自然教育课程", 56, 5),
    ("民宿管家", 4, ["旅游", "服务"], "民宿运营和客人服务", 66, 15),
    ("露营管家", 4, ["旅游", "户外"], "露营地运营", 58, 10),
    ("旅拍师", 2, ["文创", "旅游"], "旅行跟拍", 68, 10),
    ("婚礼策划师", 4, ["生活服务", "婚庆"], "婚礼策划", 64, 15),
    ("婚礼主持", 4, ["生活服务", "婚庆"], "婚礼主持", 58, 5),
    ("商业主持", 4, ["传媒", "活动"], "商业活动主持", 60, 10),
    ("活动执行", 4, ["传媒", "活动"], "活动落地执行", 66, 20),
    ("桌游主持", 4, ["娱乐", "服务"], "桌游带场", 52, 5),
    ("剧本杀DM", 4, ["娱乐", "服务"], "剧本杀主持", 60, 10),
    ("密室NPC", 4, ["娱乐", "服务"], "密室互动表演", 52, 5),
    ("游戏陪练", 4, ["游戏", "平台"], "游戏陪玩陪练", 62, 10),
    ("电竞运营", 2, ["电竞", "运营"], "赛事与战队运营", 58, 25),
    ("赛事执行", 4, ["体育", "活动"], "赛事落地执行", 56, 15),
    ("短视频编导", 2, ["传媒", "内容"], "短视频策划编导", 82, 20),
    ("短视频剪辑师", 2, ["传媒", "内容"], "视频剪辑", 80, 40),
    ("短视频运营", 2, ["传媒", "运营"], "账号运营", 78, 35),
    ("直播运营", 2, ["电商", "运营"], "直播策划运营", 82, 30),
    ("直播中控", 4, ["电商", "直播"], "直播场控", 72, 30),
    ("直播选品师", 2, ["电商", "选品"], "直播选品", 74, 30),
    ("投流优化师", 2, ["数字营销"], "广告投放优化", 80, 45),
    ("用户增长运营", 2, ["数字营销"], "用户增长", 82, 40),
    ("私域运营", 2, ["数字营销"], "私域用户运营", 76, 35),
    ("社群运营", 2, ["数字营销"], "社群运营", 70, 35),
    ("内容审核员", 3, ["互联网", "审核"], "内容审核", 68, 70),
    ("数据标注员", 3, ["人工智能", "数据"], "数据标注", 72, 75),
    ("AI训练师", 2, ["人工智能", "数据"], "训练数据和模型调优", 82, 35),
    ("AI绘画师", 2, ["人工智能", "文创"], "AI图像创作", 76, 35),
    ("AI视频制作", 2, ["人工智能", "传媒"], "AI视频制作", 78, 35),
    ("数字人运营", 2, ["人工智能", "传媒"], "数字人账号运营", 72, 35),
    ("提示词工程师", 2, ["人工智能", "技术"], "提示词设计优化", 78, 40),
    ("独立开发者", 2, ["软件", "自由职业"], "独立开发产品", 72, 20),
    ("自媒体创作者", 2, ["传媒", "自由职业"], "内容创作", 78, 20),
    ("播客主播", 2, ["传媒", "音频"], "播客制作主持", 62, 15),
    ("有声书演播", 2, ["传媒", "音频"], "有声书演播", 66, 20),
    ("配音员", 2, ["传媒", "音频"], "配音", 68, 20),
    ("插画师", 2, ["文创", "设计"], "插画创作", 74, 25),
    ("原画师", 2, ["游戏", "美术"], "游戏原画", 72, 25),
    ("3D建模师", 2, ["游戏", "数字艺术"], "3D建模", 74, 30),
    ("动画师", 2, ["文创", "动画"], "动画制作", 70, 30),
    ("视频特效师", 2, ["传媒", "后期"], "视频特效", 70, 30),
    ("调色师", 2, ["传媒", "后期"], "视频调色", 60, 25),
    ("录音师", 2, ["传媒", "音频"], "录音", 62, 20),
    ("混音师", 2, ["传媒", "音频"], "混音", 62, 20),
    ("摄影师", 2, ["传媒", "影像"], "摄影", 72, 20),
    ("摄像师", 2, ["传媒", "影像"], "摄像", 70, 20),
    ("灯光师", 2, ["传媒", "影像"], "灯光", 62, 15),
    ("跨境电商运营", 2, ["电商", "跨境"], "跨境店铺运营", 82, 35),
    ("独立站运营", 2, ["电商", "跨境"], "独立站运营", 72, 35),
    ("亚马逊运营", 2, ["电商", "跨境"], "亚马逊店铺运营", 76, 35),
    ("TikTok运营", 2, ["电商", "跨境"], "TikTok账号运营", 74, 30),
    ("海外仓运营", 2, ["物流", "跨境"], "海外仓运营", 68, 40),
    ("国际货代", 2, ["物流", "外贸"], "国际货运代理", 70, 40),
    ("外贸业务员", 2, ["外贸", "销售"], "外贸客户开发", 74, 35),
    ("供应链管理师", 2, ["物流", "管理"], "供应链管理", 76, 40),
    ("采购专员", 3, ["企业", "采购"], "采购执行", 72, 45),
    ("验厂审核员", 2, ["专业服务", "审核"], "工厂审核", 66, 30),
    ("ESG咨询师", 2, ["专业服务", "绿色"], "ESG咨询", 78, 25),
    ("碳核查员", 2, ["专业服务", "绿色"], "碳核查", 76, 25),
    ("能源管理师", 2, ["专业服务", "绿色"], "能源管理", 74, 30),
    ("光伏运维员", 6, ["新能源", "技能"], "光伏电站运维", 84, 40),
    ("风电运维员", 6, ["新能源", "技能"], "风电运维", 82, 40),
    ("充电桩运维员", 6, ["新能源", "技能"], "充电桩运维", 80, 35),
    ("新能源汽车维修工", 6, ["汽车", "技能"], "新能源汽车维修", 86, 30),
    ("动力电池回收员", 6, ["新能源", "环保"], "动力电池回收", 74, 40),
    ("无人机飞手", 4, ["低空经济", "技能"], "无人机作业", 80, 25),
    ("无人机航拍师", 2, ["传媒", "低空"], "无人机航拍", 72, 20),
    ("农业无人机飞手", 4, ["农业", "低空"], "农业植保作业", 74, 25),
    ("智慧农业技术员", 2, ["农业", "数字"], "智慧农业系统", 72, 35),
    ("乡村运营师", 2, ["乡村", "运营"], "乡村项目运营", 70, 20),
    ("社区团购团长", 4, ["零售", "社区"], "社区团购", 72, 35),
    ("驿站站长", 4, ["物流", "社区"], "快递驿站", 68, 30),
    ("房产经纪人", 4, ["房产", "销售"], "房产租售", 74, 35),
    ("二手车评估师", 2, ["汽车", "评估"], "二手车评估", 72, 30),
    ("汽车销售", 4, ["汽车", "销售"], "汽车销售", 74, 30),
    ("保险经纪人", 2, ["金融", "销售"], "保险咨询", 70, 35),
    ("职业规划师", 2, ["咨询", "教育"], "职业咨询", 66, 20),
    ("高考志愿规划师", 2, ["教育", "咨询"], "志愿填报咨询", 68, 25),
    ("留学顾问", 2, ["教育", "咨询"], "留学咨询", 66, 25),
    ("家庭教育指导师", 2, ["教育", "咨询"], "家庭教育指导", 70, 20),
    ("婚姻家庭咨询师", 2, ["咨询", "服务"], "婚姻家庭咨询", 62, 15),
    ("社工", 2, ["社会服务"], "社会工作", 68, 15),
    ("社区网格员", 3, ["社区", "服务"], "网格管理", 62, 30),
    ("人民调解员", 3, ["司法", "服务"], "矛盾调解", 60, 20),
    ("法律援助工作者", 2, ["司法", "服务"], "法律援助", 62, 25),
    ("养老规划师", 2, ["金融", "养老"], "养老规划", 70, 25),
    ("保险理赔员", 3, ["金融", "服务"], "理赔处理", 66, 45),
    ("银行客服", 3, ["金融", "服务"], "银行客服", 64, 60),
]

LEGACY_JOBS = [
    {"name": "电报业务员", "major": 3, "status": "obsolete", "tags": ["历史职业", "已取消"], "definition": "从事电报收发、译电和投递等业务的职业，已随通信技术发展被取消。", "tasks": ["历史上负责电报受理、译电、传递和投递", "该职业已取消，不建议作为职业选择"], "demand": 2, "automation": 100, "entry": 1, "education": 1},
    {"name": "寻呼机维修员", "major": 6, "status": "obsolete", "tags": ["历史职业", "已消退"], "definition": "从事寻呼机（BP机）检测、维修和保养的职业，已随移动通信普及基本消失。", "tasks": ["历史上负责寻呼机故障检测和维修", "该职业已基本消失，不建议作为职业选择"], "demand": 3, "automation": 95, "entry": 1, "education": 1},
    {"name": "胶片冲洗员", "major": 4, "status": "declining", "tags": ["历史职业", "衰退"], "definition": "从事传统胶片冲洗、放大和照片制作的人员，需求随数码摄影普及大幅下降。", "tasks": ["冲洗胶片、放大照片和整理底片", "维护冲洗药液和设备"], "demand": 12, "automation": 85, "entry": 1, "education": 1},
    {"name": "打字员", "major": 3, "status": "declining", "tags": ["衰退", "文职"], "definition": "从事文字录入、排版和校对的人员，单纯打字需求已明显减少。", "tasks": ["录入、排版和校对文稿", "整理文件和归档"], "demand": 18, "automation": 90, "entry": 1, "education": 2},
    {"name": "电话交换机务员", "major": 3, "status": "declining", "tags": ["衰退", "通信"], "definition": "从事电话交换设备值守、接续和故障处理的人员，人工交换岗位已大幅减少。", "tasks": ["值守交换设备，处理接续和故障", "记录通话和运行情况"], "demand": 15, "automation": 88, "entry": 1, "education": 2},
]

ALIASES = {
    "计算机软件工程技术人员": ["软件工程师", "程序员", "软件开发", "后端开发", "前端开发"],
    "计算机程序设计员": ["程序员", "编程", "代码"],
    "计算机软件测试员": ["软件测试", "测试工程师", "QA"],
    "会计专业人员": ["会计", "财务", "出纳"],
    "会计专业人员": ["会计", "财务", "出纳"],
    "市场营销专业人员": ["市场", "营销", "市场专员"],
    "行政办事员": ["行政", "行政专员", "文员"],
    "秘书": ["文秘", "秘书", "助理"],
    "保安员": ["保安", "安保"],
    "美发师": ["理发师", "美发", "发型师"],
    "家政服务员": ["家政", "保姆", "保洁"],
    "保洁员": ["保洁", "清洁"],
    "养老护理员": ["护工", "养老护理", "护理员"],
    "医疗护理员": ["护工", "护理员"],
    "幼儿园教师": ["幼师", "幼儿园老师"],
    "小学教师": ["小学老师", "教师"],
    "初级中学教师": ["初中老师", "教师"],
    "高级中学教师": ["高中老师", "教师"],
    "中等职业学校教师": ["职校老师", "教师"],
    "翻译": ["英语翻译", "翻译员"],
    "文字记者": ["记者", "采编"],
    "文字编辑": ["编辑", "文案编辑"],
    "网络编辑": ["新媒体编辑", "网站编辑"],
    "节目主持人": ["主持人", "主持"],
    "剪辑师": ["视频剪辑", "剪辑"],
    "短视频剪辑师": ["短视频剪辑", "剪辑"],
    "摄影师": ["摄影", "拍照"],
    "商业摄影师": ["商业摄影", "产品摄影"],
    "电子商务师": ["电商", "电商运营"],
    "数据分析处理工程技术人员": ["数据分析", "数据治理", "数据分析师"],
    "大数据工程技术人员": ["大数据", "数据工程"],
    "人工智能工程技术人员": ["AI工程师", "人工智能"],
    "人工智能训练师": ["AI训练师", "数据标注"],
    "生成式人工智能系统应用员": ["AI应用", "大模型应用", "AIGC"],
    "电工": ["电工", "维修电工"],
    "焊工": ["焊工", "电焊工"],
    "车工": ["车工", "数控车工"],
    "铣工": ["铣工", "数控铣工"],
    "汽车销售": ["汽车销售", "4S店销售"],
    "金融产品销售专业人员": ["金融销售", "理财顾问"],
    "物流服务师": ["物流", "物流运营"],
    "仓储管理员": ["仓管", "仓库管理"],
    "采购员": ["采购", "采购专员"],
    "外贸业务员": ["外贸", "外贸销售"],
    "报关人员": ["报关", "报关员"],
    "律师": ["律师", "法律"],
    "法官": ["法官", "法院"],
    "人民警察": ["警察", "公安"],
    "消防员": ["消防员", "消防"],
    "社工": ["社工", "社会工作者"],
    "保育师": ["保育员", "保育"],
    "中式面点师": ["面点师", "中式面点"],
    "西式面点师": ["西点师", "西式面点"],
    "咖啡师": ["咖啡师", "咖啡"],
    "调酒师": ["调酒师", "调酒"],
    "宠物美容师": ["宠物美容", "宠物洗护"],
    "宠物医师": ["宠物医生", "兽医"],
    "健身教练": ["健身教练", "私教"],
    "瑜伽教练": ["瑜伽教练", "瑜伽老师"],
    "游泳教练": ["游泳教练", "游泳老师"],
    "网约车司机": ["网约车", "司机"],
    "代驾司机": ["代驾", "司机"],
    "货运司机": ["货车司机", "货运"],
    "快递员": ["快递", "快递员"],
    "外卖骑手": ["外卖", "骑手", "送外卖"],
    "网络主播": ["主播", "直播"],
    "直播运营": ["直播运营", "直播"],
    "短视频运营": ["短视频运营", "新媒体运营"],
    "用户增长运营师": ["用户增长", "增长运营"],
    "跨境电商运营管理师": ["跨境电商", "跨境运营"],
    "跨境电商运营": ["跨境电商", "跨境运营"],
    "养老服务师": ["养老服务", "养老"],
    "家政服务经理人": ["家政经理", "家政管理"],
    "装修管家": ["装修管家", "家装管理"],
    "室内环境治理员": ["甲醛治理", "室内环境"],
    "无人机群飞行规划员": ["无人机规划", "无人机"],
    "无人机驾驶员": ["无人机飞手", "飞手"],
    "无人机飞手": ["无人机飞手", "飞手"],
    "光伏运维员": ["光伏运维", "光伏"],
    "风电运维员": ["风电运维", "风电"],
    "充电桩运维员": ["充电桩运维", "充电桩"],
    "新能源汽车维修工": ["新能源汽车维修", "电车维修"],
    "碳核查员": ["碳核查", "碳管理"],
    "ESG咨询师": ["ESG", "ESG咨询"],
    "职业规划师": ["职业规划", "生涯规划"],
    "高考志愿规划师": ["志愿填报", "高考规划"],
    "留学顾问": ["留学", "留学咨询"],
    "家庭教育指导师": ["家庭教育", "家长指导"],
    "婚姻家庭咨询师": ["婚姻咨询", "家庭咨询"],
    "人民调解员": ["调解员", "调解"],
    "社区网格员": ["网格员", "社区"],
    "保险经纪人": ["保险经纪", "保险"],
    "保险理赔员": ["理赔", "保险理赔"],
    "房产经纪人": ["房产中介", "房地产经纪"],
    "二手车评估师": ["二手车评估", "二手车"],
}

CITY_ROWS = [
    ("北京", "北京", "一线", ["互联网", "文化传媒", "金融", "科技", "教育"]),
    ("上海", "上海", "一线", ["金融", "贸易", "互联网", "文创", "生物医药"]),
    ("广州", "广东", "一线", ["商贸", "互联网", "汽车", "会展", "文创"]),
    ("深圳", "广东", "一线", ["科技", "电子", "互联网", "金融", "跨境电商"]),
    ("杭州", "浙江", "新一线", ["电商", "互联网", "数字内容", "智能制造"]),
    ("成都", "四川", "新一线", ["软件", "游戏", "文创", "会展", "生物医药"]),
    ("武汉", "湖北", "新一线", ["光电子", "汽车", "生物医药", "软件"]),
    ("西安", "陕西", "新一线", ["航空航天", "软件", "电子", "文旅"]),
    ("南京", "江苏", "新一线", ["软件", "电子", "生物医药", "教育"]),
    ("苏州", "江苏", "新一线", ["制造", "电子", "生物医药", "纳米技术"]),
    ("天津", "天津", "新一线", ["制造", "港口物流", "金融", "航空航天"]),
    ("重庆", "重庆", "新一线", ["汽车", "电子", "制造", "物流"]),
    ("长沙", "湖南", "新一线", ["工程机械", "文创", "互联网", "餐饮"]),
    ("郑州", "河南", "新一线", ["物流", "制造", "电子", "商贸"]),
    ("青岛", "山东", "新一线", ["制造", "港口物流", "家电", "海洋经济"]),
    ("合肥", "安徽", "新一线", ["科技", "新能源汽车", "家电", "人工智能"]),
    ("佛山", "广东", "二线", ["制造", "家电", "陶瓷", "家具"]),
    ("东莞", "广东", "二线", ["制造", "电子", "外贸", "物流"]),
    ("宁波", "浙江", "二线", ["港口物流", "制造", "外贸", "家电"]),
    ("厦门", "福建", "二线", ["外贸", "电子", "旅游", "文创"]),
    ("福州", "福建", "二线", ["制造", "外贸", "软件", "海洋经济"]),
    ("无锡", "江苏", "二线", ["制造", "物联网", "集成电路", "生物医药"]),
    ("常州", "江苏", "二线", ["制造", "新能源", "机器人", "纺织"]),
    ("南通", "江苏", "二线", ["制造", "船舶海工", "家纺", "建筑"]),
    ("徐州", "江苏", "二线", ["工程机械", "能源", "物流", "制造"]),
    ("济南", "山东", "二线", ["制造", "软件", "生物医药", "物流"]),
    ("烟台", "山东", "二线", ["制造", "化工", "食品", "海洋经济"]),
    ("潍坊", "山东", "二线", ["农业", "制造", "化工", "食品"]),
    ("大连", "辽宁", "二线", ["港口物流", "软件", "装备制造", "旅游"]),
    ("沈阳", "辽宁", "二线", ["装备制造", "汽车", "软件", "物流"]),
    ("长春", "吉林", "二线", ["汽车", "轨道客车", "农业", "生物医药"]),
    ("哈尔滨", "黑龙江", "二线", ["装备制造", "食品", "旅游", "物流"]),
    ("石家庄", "河北", "二线", ["生物医药", "制造", "物流", "商贸"]),
    ("太原", "山西", "二线", ["能源", "制造", "新材料", "文旅"]),
    ("南昌", "江西", "二线", ["电子", "汽车", "航空", "制造"]),
    ("昆明", "云南", "二线", ["旅游", "农业", "物流", "生物医药"]),
    ("贵阳", "贵州", "二线", ["大数据", "旅游", "制造", "农业"]),
    ("南宁", "广西", "二线", ["东盟贸易", "农业", "物流", "制造"]),
    ("海口", "海南", "二线", ["旅游", "免税贸易", "农业", "康养"]),
    ("兰州", "甘肃", "二线", ["能源化工", "装备制造", "物流", "农业"]),
    ("乌鲁木齐", "新疆", "二线", ["能源", "农业", "物流", "旅游"]),
    ("呼和浩特", "内蒙古", "二线", ["乳业", "能源", "农业", "物流"]),
    ("银川", "宁夏", "二线", ["能源化工", "农业", "新材料", "旅游"]),
    ("西宁", "青海", "二线", ["清洁能源", "旅游", "农业", "盐湖化工"]),
    ("拉萨", "西藏", "二线", ["旅游", "农业", "商贸", "公共服务"]),
]


def clamp(value: float) -> int:
    return int(max(0, min(100, round(value))))


def add(arr, idx, amount):
    arr[idx] = clamp(arr[idx] + amount)


def keyword_boost(text, name, major, tags):
    """Refine the base profile with keyword evidence."""
    riasec = list(RIASEC_BASE[major])
    talent = list(TALENT_BASE[major])
    style = list(STYLE_BASE[major])
    blob = f"{name} {text} {' '.join(tags)}"

    def has(pattern):
        return re.search(pattern, blob) is not None

    if has(r"人工智能|生成式|大模型|算法|数据|软件|程序|互联网|网络安全|云网|工业互联网|数字|智能|区块链|物联网|芯片|集成电路|电子电路|机器人"):
        add(riasec, 1, 14); add(riasec, 5, 6)
        add(talent, 0, 14); add(talent, 2, 4)
        add(style, 0, 14); add(style, 6, 6)
    if has(r"医|药|护理|康复|口腔|卫生|养老|保育|社工|心理|营养|助产|照护|健康"):
        add(riasec, 3, 16); add(riasec, 1, 6)
        add(talent, 4, 16); add(talent, 3, 6)
        add(style, 2, 14); add(style, 9, 18)
    if has(r"教师|教育|培训|教练|讲师|教研|幼教|研学|营地|自然教育"):
        add(riasec, 3, 16); add(riasec, 2, 6)
        add(talent, 3, 14); add(talent, 4, 8)
        add(style, 2, 14); add(style, 9, 8)
    if has(r"设计|艺术|编辑|记者|播音|主持|摄影|摄像|动画|游戏|文创|广告|策划|编剧|导演|演员|音乐|美术|插画|原画|建模|剪辑|特效|调色|配音|播客|自媒体|内容"):
        add(riasec, 2, 18); add(riasec, 4, 6)
        add(talent, 2, 18); add(talent, 3, 8)
        add(style, 1, 18); add(style, 8, 6)
    if has(r"销售|市场|商务|经纪|运营|经理|采购|贸易|客户|营销|创业|投资|金融|保险|房产|直播|电商|跨境|投流|增长|私域|社群|买手"):
        add(riasec, 4, 18); add(riasec, 3, 6)
        add(talent, 3, 14); add(talent, 5, 6)
        add(style, 3, 16); add(style, 2, 8); add(style, 8, 6)
    if has(r"会计|财务|审计|统计|档案|文秘|行政|人事|法务|书记员|银行|税务|报关|审核|质检|检验|校对|录入|客服"):
        add(riasec, 5, 18); add(riasec, 1, 4)
        add(talent, 0, 8); add(talent, 5, 10)
        add(style, 4, 16); add(style, 6, 14)
    if has(r"工|焊|钳|车|铣|铸|锻|装配|维修|安装|操作|司机|驾驶|施工|建筑|电工|管道|机械|制造|加工|成型|炼铁|纺织|印刷|包装|仓储|分拣|物流|配送|快递|外卖|跑腿|代驾"):
        add(riasec, 0, 16); add(riasec, 5, 6)
        add(talent, 1, 18); add(talent, 5, 6)
        add(style, 5, 18); add(style, 7, 8)
    if has(r"农|林|牧|渔|种植|养殖|园艺|兽医|农机|地质|测绘|采矿|水利|环境|气象|航海|航空|飞行|户外|露营|滑雪|潜水|攀岩|无人机"):
        add(riasec, 0, 12); add(riasec, 1, 6)
        add(talent, 1, 10); add(talent, 0, 4)
        add(style, 7, 18); add(style, 5, 8)
    if has(r"碳|环保|环境|能源|电力|光伏|风电|储能|氢|再生|节能|生态|园林|水务|污水|绿色"):
        add(riasec, 0, 8); add(riasec, 1, 8)
        add(talent, 0, 6); add(talent, 1, 8)
        add(style, 6, 6); add(style, 7, 8)
    if has(r"平台|自由职业|直播|短视频|电商|自媒体|内容|社群|私域|用户增长|选品|投流|主播|博主|网约车|外卖|跑腿|代驾|独立"):
        add(riasec, 4, 10); add(riasec, 2, 6)
        add(talent, 3, 8); add(talent, 2, 6)
        add(style, 8, 10); add(style, 1, 6)

    # Keep arrays coherent: anti-correlated dimensions are not forced to zero,
    # because most jobs contain a mix of tasks.
    return [clamp(v) for v in riasec], [clamp(v) for v in talent], [clamp(v) for v in style]


def pick_environment(name, text, major, tags):
    env = []
    blob = f"{name} {text} {' '.join(tags)}"
    if re.search(r"办公室|文职|行政|会计|财务|审计|法务|客服|审核|设计|软件|程序|数据|运营|策划|编辑|文案", blob):
        env.append("办公室")
    if re.search(r"实验室|研究|检测|化验|生物|化学|医药", blob):
        env.append("实验室")
    if re.search(r"医院|护理|口腔|康复|养老|照护|诊所", blob):
        env.append("医院/照护机构")
    if re.search(r"学校|教师|教育|培训|教练|研学", blob):
        env.append("学校/培训场地")
    if re.search(r"户外|现场|施工|建筑|农|林|牧|渔|地质|测绘|采矿|物流|配送|快递|外卖|跑腿|司机|驾驶|无人机|露营|滑雪|潜水|攀岩|旅游", blob):
        env.append("户外/现场")
    if re.search(r"车间|制造|加工|装配|维修|焊|钳|车|铣|铸|锻|操作|机械|电工|管道|仓储|分拣", blob):
        env.append("车间/现场")
    if re.search(r"门店|零售|餐饮|咖啡|烘焙|美业|理发|宠物|酒店|民宿|会展|活动", blob):
        env.append("门店/服务现场")
    if re.search(r"远程|线上|平台|自由职业|自媒体|直播|电商|独立开发", blob):
        env.append("线上/远程")
    if not env:
        env = ["室内", "办公室"] if major in (1, 2, 3) else ["现场"]
    return list(dict.fromkeys(env))[:4]


def estimate_social(name, text, major, tags):
    blob = f"{name} {text} {' '.join(tags)}"
    if re.search(r"客服|销售|教师|教练|护理|照护|养老|社工|主播|主持|导游|经纪|运营|市场|商务|餐饮|美业|理发|宠物|婚礼|活动|调解", blob):
        return 4
    if re.search(r"管理|经理|负责人|采购|外贸|房产|保险|咨询", blob):
        return 3
    if re.search(r"软件|程序|数据|研究|实验|设计|编辑|翻译|档案|审计|会计|制造|维修|司机|仓储|分拣", blob):
        return 2
    return 3 if major in (1, 4) else 2


def estimate_physical(name, text, major, tags):
    blob = f"{name} {text} {' '.join(tags)}"
    if re.search(r"施工|建筑|搬运|搬家|配送|快递|外卖|跑腿|司机|货运|农|林|牧|渔|采矿|焊|钳|铸|锻|装配|维修|安装|电工|管道|仓储|分拣|制造|加工|户外|露营|滑雪|潜水|攀岩|巡救", blob):
        return 4
    if re.search(r"护理|养老|照护|陪护|助浴|宠物|美业|理发|餐饮|咖啡|烘焙|门店|巡检|运维", blob):
        return 3
    return 1 if major in (1, 2, 3) else 2


def estimate_change(name, text, major, tags):
    blob = f"{name} {text} {' '.join(tags)}"
    if re.search(r"创业|自由职业|平台|自媒体|直播|电商|跨境|独立开发|销售|市场|经纪|主播|内容|设计|游戏|AI|人工智能", blob):
        return 4
    if re.search(r"管理|经理|负责人|运营|咨询|策划|采购|外贸", blob):
        return 3
    return 2


ENTRY_LABELS = {
    1: "低门槛/短期上手",
    2: "中等/需要培训",
    3: "较高/需要学历或证书",
    4: "高/需要经验或专业背景",
}
EDU_LABELS = {
    1: "不限/初中",
    2: "高中/中专",
    3: "大专",
    4: "本科",
    5: "硕士及以上",
}


def infer_entry_education(name, major, tags):
    """A conservative name/major-based estimate, not a hiring requirement.

    Official occupation entries do not carry a single education level: the same
    occupation can be entered at different levels in different industries. This
    function keeps the estimate coarse and explicitly labelled as a reference.
    """
    text = f"{name} {' '.join(tags)}"
    # Licensed / long-cycle professions
    if re.search(r"医师|医生|牙医|中医|药师|律师|法官|检察官|公证员|注册会计师|注册建筑师|规划师", text):
        return 4, 4
    if re.search(r"护士|护师|助产士|康复治疗师|医学影像技师|检验技师|口腔卫生技师", text):
        return 3, 3
    if re.search(r"普通高等学校教师|高等职业学校教师|高等学校教师|大学教师|教授|研究员|研究人员|科学家|博士", text):
        return 4, 5
    if re.search(r"中等职业学校教师|中学教师|高中教师|中职教师|特教教师", text):
        return 3, 4
    if re.search(r"小学教师|幼儿教师|幼儿园|保育员|教研员", text):
        return 3, 3
    if re.search(r"教师|教练|培训师|讲师|导师", text):
        return 3, 3
    if re.search(r"工程师|设计师|会计师|审计师|税务师|经济师|统计师|记者|编辑|翻译|建筑师|测绘师|安全评价师", text):
        return 3, 4
    if re.search(r"企业负责人|总经理|总监|厂长|院长|校长|所长|主任|经理|负责人", text):
        return 4, 4
    if re.search(r"主管|组长|领班|店长|站长", text):
        return 3, 3
    # Skilled trades and services
    if re.search(r"电工|焊工|钳工|车工|铣工|铸工|锻工|维修|安装|操作|司机|驾驶员|厨师|面点|烘焙|美容|美发|理发|美甲|护理员|养老|陪护|家政|保洁|保安|消防|快递|配送|外卖|仓储|分拣|农业|林业|畜牧|渔业|养殖|种植", text):
        return 2, 2
    if re.search(r"文员|秘书|打字|录入|客服|收银|销售|店员|营业员|前台|话务|审核|档案|统计|采购|跟单", text):
        return 2, 2
    # Major-level fallback
    if major == 1:
        return 4, 4
    if major == 2:
        return 3, 3
    if major in (3, 6, 7):
        return 2, 2
    return 1, 1


def make_record(item, source):
    name = item["name"].strip()
    major = int(item.get("major", 8))
    definition = item.get("definition", "")
    tasks = item.get("tasks", [])
    tags = list(dict.fromkeys(item.get("tags", [])))
    status = item.get("status", "active")
    riasec, talent, style = keyword_boost(definition + " " + " ".join(tasks), name, major, tags)

    demand = item.get("demand")
    if demand is None:
        demand = DEMAND_BASE[major]
        if "数字" in tags or "人工智能" in tags:
            demand += 12
        if "绿色" in tags or "新能源" in tags:
            demand += 8
        if "新职业" in tags:
            demand += 10
        if status == "declining":
            demand = 20
        if status == "obsolete":
            demand = 5
    demand = clamp(demand)

    automation = item.get("automation")
    if automation is None:
        automation = AUTOMATION_BASE[major]
        if "数字" in tags or "人工智能" in tags:
            automation -= 10
        if "创意" in tags or "照护" in tags or "服务" in tags:
            automation -= 8
        if "文职" in tags or "审核" in tags or "数据" in tags:
            automation += 8
        if status == "obsolete":
            automation = 100
        if status == "declining":
            automation = max(automation, 80)
    automation = clamp(automation)

    # Name-level adjustment for official entries that do not carry explicit
    # demand/automation estimates. Kept small and directional, not a forecast.
    if item.get("demand") is None:
        if re.search(r"医师|医生|护士|护师|药师|康复|养老|照护|护理|公共卫生", name):
            demand += 10
        elif re.search(r"软件|数据|人工智能|网络安全|云|芯片|集成电路|新能源|储能|光伏|风电|新能源汽车|机器人", name):
            demand += 8
        elif re.search(r"教师|教练|研学|课程|教育", name):
            demand += 5
        elif re.search(r"文员|打字|录入|客服|收银|审核|分拣|装配|流水线|司机|翻译|档案", name):
            demand -= 5
    if item.get("automation") is None:
        if re.search(r"医师|医生|护士|护师|药师|康复|养老|照护|护理|教师|教练|心理咨询", name):
            automation -= 10
        elif re.search(r"软件|数据|人工智能|网络安全|云|芯片|集成电路|机器人", name):
            automation -= 5
        elif re.search(r"文员|打字|录入|客服|收银|审核|分拣|装配|流水线|司机|翻译|档案", name):
            automation += 10
    demand = clamp(demand)
    automation = clamp(automation)

    inferred_entry, inferred_edu = infer_entry_education(name, major, tags)
    entry_level = int(item.get("entry", inferred_entry))
    education_level = int(item.get("education", inferred_edu))
    entry_label = ENTRY_LABELS.get(entry_level, ENTRY_LABELS[2])
    education_label = EDU_LABELS.get(education_level, EDU_LABELS[2])

    env = pick_environment(name, definition + " " + " ".join(tasks), major, tags)
    social = estimate_social(name, definition, major, tags)
    physical = estimate_physical(name, definition, major, tags)
    change = estimate_change(name, definition, major, tags)

    if status in ("declining", "obsolete"):
        tags.append("不推荐" if status == "declining" else "已取消")

    return {
        "id": item.get("id") or item.get("code") or name,
        "code": item.get("code", ""),
        "name": name,
        "major": major,
        "majorName": MAJOR_NAMES[major],
        "minor": item.get("minor", ""),
        "minorName": item.get("minorName", ""),
        "status": status,
        "source": source,
        "newBatch": item.get("newBatch", ""),
        "tags": list(dict.fromkeys(tags)),
        "demand": demand,
        "automation": automation,
        "entry": entry_level,
        "entryLabel": entry_label,
        "education": education_level,
        "educationLabel": education_label,
        "riasec": riasec,
        "talent": talent,
        "style": style,
        "social": social,
        "physical": physical,
        "change": change,
        "env": env,
        "aliases": ALIASES.get(name, []),
        "definition": definition[:500],
        "tasks": tasks[:10],
        "workTypes": item.get("workTypes", ""),
        "featured": False,
    }


def main():
    official = json.loads(RAW.read_text(encoding="utf-8"))
    records = []
    seen = set()

    for row in official:
        rec = make_record(row, "官方职业分类大典")
        records.append(rec)
        seen.add(rec["name"])

    # New occupations: mark existing official rows as new instead of duplicating.
    for idx, item in enumerate(NEW_JOBS):
        batch = "2024" if idx < 19 else "2025"
        if item["name"] in seen:
            for rec in records:
                if rec["name"] == item["name"]:
                    rec["status"] = "new"
                    rec["newBatch"] = batch
                    rec["tags"] = list(dict.fromkeys(rec["tags"] + ["新职业"] + item.get("tags", [])))
                    rec["demand"] = max(rec["demand"], item.get("demand", 80))
                    rec["automation"] = min(rec["automation"], item.get("automation", 35))
                    rec["source"] = "官方职业分类大典 + 人社部新职业"
                    break
            continue
        item = dict(item)
        item["code"] = f"NEW-{batch}-{idx+1:02d}"
        item["id"] = item["code"]
        item["newBatch"] = batch
        rec = make_record(item, f"人社部{batch}年新职业")
        records.append(rec)
        seen.add(rec["name"])

    for idx, (name, major, tags, service, demand, automation) in enumerate(PLATFORM_JOBS):
        if name in seen:
            continue
        definition = f"在平台、社区或市场中，以“{name}”为职业，提供{service}相关服务，按订单或项目交付。"
        tasks = [
            f"了解客户需求，确认{service}的服务范围、时间和交付标准",
            f"按约定完成{service}的核心工作",
            "交付后做好记录、复盘和口碑维护",
        ]
        item = {
            "name": name,
            "code": f"PLAT-{idx+1:03d}",
            "id": f"PLAT-{idx+1:03d}",
            "major": major,
            "tags": ["平台/自由职业补充"] + tags,
            "definition": definition,
            "tasks": tasks,
            "demand": demand,
            "automation": automation,
            "entry": 1,
            "education": 1,
            "status": "active",
        }
        rec = make_record(item, "平台/自由职业补充")
        records.append(rec)
        seen.add(rec["name"])

    for idx, item in enumerate(LEGACY_JOBS):
        if item["name"] in seen:
            for rec in records:
                if rec["name"] == item["name"]:
                    rec["status"] = item["status"]
                    rec["tags"] = list(dict.fromkeys(rec["tags"] + item.get("tags", [])))
                    rec["demand"] = item["demand"]
                    rec["automation"] = item["automation"]
                    rec["source"] = "官方职业分类大典 + 历史职业提示"
                    break
            continue
        item = dict(item)
        item["code"] = f"OLD-{idx+1:02d}"
        item["id"] = item["code"]
        rec = make_record(item, "历史职业提示")
        records.append(rec)
        seen.add(rec["name"])

    # Featured: all new jobs + high-demand digital/green/health/education/creative
    # + a spread of hands-on and service jobs. Target about 300.
    candidates = []
    for rec in records:
        if rec["status"] in ("declining", "obsolete"):
            continue
        score = rec["demand"]
        if "新职业" in rec["tags"]:
            score += 30
        if any(t in rec["tags"] for t in ["数字", "绿色", "人工智能", "照护", "教育", "创意", "技术"]):
            score += 10
        candidates.append((score, rec))
    candidates.sort(key=lambda x: (-x[0], x[1]["name"]))
    for _, rec in candidates[:300]:
        rec["featured"] = True

    # Sort: major, then demand desc, then name
    records.sort(key=lambda r: (r["major"], -r["demand"], r["name"]))

    basic = []
    details = {str(i): [] for i in range(1, 9)}
    for rec in records:
        basic.append({k: rec[k] for k in [
            "id", "code", "name", "major", "majorName", "minor", "minorName",
            "status", "source", "newBatch", "tags", "demand", "automation",
            "entry", "entryLabel", "education", "educationLabel",
            "riasec", "talent", "style", "social", "physical", "change",
            "env", "aliases", "featured",
        ]})
        details[str(rec["major"])].append({k: rec[k] for k in [
            "id", "code", "name", "major", "majorName", "minorName", "status",
            "source", "newBatch", "tags", "definition", "tasks", "workTypes",
            "entryLabel", "educationLabel", "demand", "automation", "env",
        ]})

    (DATA / "occupations.json").write_text(json.dumps(basic, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for major, rows in details.items():
        (DATA / "details" / f"{major}.json").write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    cities = []
    for name, province, tier, industries in CITY_ROWS:
        cities.append({
            "name": name,
            "province": province,
            "tier": tier,
            "industries": industries,
            "channels": ["招聘平台", "本地人才市场", "产业园区招聘", "企业官网/公众号"],
        })
    (DATA / "cities.json").write_text(json.dumps(cities, ensure_ascii=False, indent=1), encoding="utf-8")

    meta = {
        "version": "2.0.2",
        "generatedAt": "2026-12-24",
        "total": len(records),
        "official": len([r for r in records if r["source"].startswith("官方")]),
        "new": len([r for r in records if "新职业" in r["tags"]]),
        "platform": len([r for r in records if "平台/自由职业补充" in r["source"]]),
        "legacy": len([r for r in records if "历史职业" in r["tags"]]),
        "featured": len([r for r in records if r["featured"]]),
        "sources": [
            "《中华人民共和国职业分类大典（2022年版）》",
            "人力资源社会保障部2024年19个新职业",
            "人力资源社会保障部2025年17个新职业",
            "平台/自由职业补充（工作内容为概括）",
        ],
        "note": "不展示薪资、收入、待遇数据；职业信息以官方分类和公开招聘要求为准。",
    }
    (DATA / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")

    print(json.dumps(meta, ensure_ascii=False, indent=1))
    print("first:", basic[0]["name"], "last:", basic[-1]["name"])
    print("sizes:", {p.name: p.stat().st_size for p in [DATA / "occupations.json", DATA / "meta.json"]})


if __name__ == "__main__":
    main()