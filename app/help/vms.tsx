import { HelpTopic, PVE_DOCS, type HelpContext, type HelpTopics } from "./types";

/** Help topics for the virtual machine list and the create VM wizard. */
const qmDocs = (context: HelpContext) => [{ href: PVE_DOCS.qm, text: context.language === "ko" ? "QEMU/KVM 가상 머신" : "QEMU/KVM virtual machines" }];

const topics: HelpTopics = {
  "vms.list": (context) => (
    <HelpTopic context={context} header={context.language === "ko" ? "가상 머신" : "Virtual machines"} learnMore={qmDocs(context)}>
      {context.language === "ko" ? (
        <>
          <p>클러스터의 모든 노드에 있는 QEMU/KVM 가상 머신(VM)과 VM 템플릿을 표시합니다. 이름을 선택하면 VM 상세 정보가 열립니다.</p>
          <h3>VM 상태</h3>
          <dl>
            <dt>종료</dt>
            <dd>게스트 운영 체제에 ACPI 종료 요청을 보냅니다. 게스트가 요청에 응답해야 합니다.</dd>
            <dt>재부팅</dt>
            <dd>게스트를 정상적으로 종료한 다음 다시 시작합니다.</dd>
            <dt>강제 중지</dt>
            <dd>전원을 끄는 것처럼 VM을 즉시 중지합니다. 저장하지 않은 데이터가 손실될 수 있으므로 VMID를 입력해 확인해야 합니다.</dd>
          </dl>
          <h3>작업</h3>
          <ul>
            <li><b>복제</b>: VM이나 템플릿의 사본을 생성합니다. 연결된 복제는 템플릿에서만 사용할 수 있습니다.</li>
            <li><b>마이그레이션</b>: VM을 다른 노드로 이동합니다. 실행 중인 VM은 온라인 마이그레이션을 사용합니다.</li>
            <li><b>템플릿으로 변환</b>: 중지된 VM을 템플릿으로 바꿉니다. 이 작업은 되돌릴 수 없습니다.</li>
            <li><b>삭제</b>: 중지된 VM과 해당 디스크를 영구적으로 삭제합니다.</li>
          </ul>
          <p>필터에서 상태, 노드, 태그, 풀 같은 속성으로 목록을 좁힐 수 있습니다. 표시할 열과 페이지 크기는 기본 설정에서 변경하며 이 브라우저에 저장됩니다.</p>
        </>
      ) : (
        <>
          <p>This page lists the QEMU/KVM virtual machines (VMs) and VM templates on every node in the cluster. Choose a name to open the VM details.</p>
          <h3>VM state</h3>
          <dl>
            <dt>Shut down</dt>
            <dd>Sends an ACPI shutdown request to the guest operating system. The guest must respond to it.</dd>
            <dt>Reboot</dt>
            <dd>Shuts the guest down cleanly and starts it again.</dd>
            <dt>Force stop</dt>
            <dd>Stops the VM immediately, like pulling the power cord. Unsaved data can be lost, so you confirm by entering the VMID.</dd>
          </dl>
          <h3>Actions</h3>
          <ul>
            <li><b>Clone</b> creates a copy of a VM or template. Linked clones are available only for templates.</li>
            <li><b>Migrate</b> moves a VM to another node. Running VMs use online migration.</li>
            <li><b>Convert to template</b> turns a stopped VM into a template. You can&apos;t undo this.</li>
            <li><b>Delete</b> permanently removes stopped VMs and their disks.</li>
          </ul>
          <p>Use the filter to narrow the list by properties such as status, node, tag, or pool. Choose visible columns and page size in the preferences. They&apos;re saved in this browser.</p>
        </>
      )}
    </HelpTopic>
  ),

  "vms.create": (context) => (
    <HelpTopic context={context} header={context.language === "ko" ? "가상 머신 생성" : "Create virtual machine"} learnMore={qmDocs(context)}>
      {context.language === "ko" ? (
        <>
          <p>마법사는 하나의 SCSI 부팅 디스크, 하나의 네트워크 장치, 선택적 설치 ISO를 갖춘 QEMU/KVM 가상 머신을 생성합니다.</p>
          <ul>
            <li><b>이름 및 위치</b>: VM 이름, 실행할 노드, 클러스터 고유 VMID입니다.</li>
            <li><b>운영 체제</b>: 게스트 OS 유형과 설치 미디어입니다.</li>
            <li><b>하드웨어</b>: 펌웨어, 프로세서, 메모리입니다.</li>
            <li><b>스토리지 및 네트워크</b>: 부팅 디스크와 네트워크 브리지입니다.</li>
            <li><b>추가 설정</b>: 시작, 게스트 에이전트, 장치, 태그입니다. 기본값을 그대로 사용해도 됩니다.</li>
          </ul>
          <p>검토 페이지에서 각 섹션의 편집을 선택하면 해당 단계로 돌아갑니다. VM 생성을 선택하면 Proxmox VE 작업이 시작되고 알림에서 진행 상황을 확인할 수 있습니다.</p>
          <p>생성 후에는 VM 상세 정보에서 디스크, 네트워크 장치 및 기타 하드웨어를 추가할 수 있습니다.</p>
        </>
      ) : (
        <>
          <p>The wizard creates a QEMU/KVM virtual machine with one SCSI boot disk, one network device, and an optional installation ISO.</p>
          <ul>
            <li><b>Name and location</b>: the VM name, the node that runs it, and a VMID that is unique in the cluster.</li>
            <li><b>Operating system</b>: the guest OS type and the installation media.</li>
            <li><b>Hardware</b>: firmware, processors, and memory.</li>
            <li><b>Storage and network</b>: the boot disk and the network bridge.</li>
            <li><b>Additional settings</b>: startup, guest agent, devices, and tags. The defaults work for most VMs.</li>
          </ul>
          <p>On the review page, choose <b>Edit</b> on a section to return to its step. When you choose <b>Create VM</b>, Proxmox VE starts a task. You can follow its progress in the notifications.</p>
          <p>After the VM is created, you can add more disks, network devices, and other hardware from the VM details.</p>
        </>
      )}
    </HelpTopic>
  ),

  "vms.create.name": (context) => (
    <HelpTopic context={context} header={context.language === "ko" ? "이름 및 위치 지정" : "Specify name and location"} learnMore={qmDocs(context)}>
      {context.language === "ko" ? (
        <dl>
          <dt>이름</dt>
          <dd>콘솔과 작업 기록에서 VM을 식별합니다. Proxmox VE는 <code>web-01</code>이나 <code>db.example</code>처럼 유효한 DNS 이름만 허용합니다.</dd>
          <dt>노드</dt>
          <dd>VM이 실행되고 구성이 저장되는 노드입니다. 스토리지, ISO 이미지, 네트워크 브리지 목록은 선택한 노드에서 불러옵니다.</dd>
          <dt>VMID</dt>
          <dd>클러스터 전체에서 고유한 숫자 ID입니다(100-999999999). 디스크 볼륨 이름에도 사용되며 나중에 변경할 수 없습니다. 사용 가능한 다음 ID가 미리 입력됩니다.</dd>
        </dl>
      ) : (
        <dl>
          <dt>Name</dt>
          <dd>Identifies the VM in the console and in task history. Proxmox VE accepts valid DNS names only, such as <code>web-01</code> or <code>db.example</code>.</dd>
          <dt>Node</dt>
          <dd>The node that runs the VM and stores its configuration. The storage, ISO images, and network bridges in later steps come from this node.</dd>
          <dt>VMID</dt>
          <dd>A numeric ID that is unique across the cluster (100 to 999999999). Disk volume names include it, and you can&apos;t change it later. The next free ID is filled in for you.</dd>
        </dl>
      )}
    </HelpTopic>
  ),

  "vms.create.os": (context) => (
    <HelpTopic context={context} header={context.language === "ko" ? "운영 체제 선택" : "Choose operating system"} learnMore={qmDocs(context)}>
      {context.language === "ko" ? (
        <>
          <p><b>게스트 OS 유형</b>에 따라 Proxmox VE가 적용하는 최적화가 달라집니다. 예를 들어 Windows 유형은 Hyper-V 확장 기능을 활성화합니다.</p>
          <p><b>ISO 이미지</b>는 CD/DVD 드라이브(<code>ide2</code>)로 연결되며 기본 부팅 순서에서 디스크 다음에 시도됩니다. 목록에는 선택한 노드에서 ISO 콘텐츠를 허용하는 스토리지의 이미지가 표시됩니다.</p>
          <p>새 ISO는 스토리지 페이지에서 업로드합니다. Windows 게스트에는 설치 중 VirtIO 드라이버 ISO가 필요할 수 있습니다.</p>
        </>
      ) : (
        <>
          <p>The <b>guest OS type</b> decides which optimizations Proxmox VE applies. For example, Windows types enable Hyper-V enlightenments.</p>
          <p>The <b>ISO image</b> is attached as a CD/DVD drive (<code>ide2</code>), which the default boot order tries after the disk. The list shows images on storage of the selected node that allows ISO content.</p>
          <p>Upload new ISO images from the Storage page. Windows guests can need the VirtIO driver ISO during installation.</p>
        </>
      )}
    </HelpTopic>
  ),

  "vms.create.hardware": (context) => (
    <HelpTopic context={context} header={context.language === "ko" ? "하드웨어 구성" : "Configure hardware"} learnMore={qmDocs(context)}>
      {context.language === "ko" ? (
        <>
          <h3>시스템</h3>
          <p>최신 운영 체제에는 OVMF(UEFI) 펌웨어와 q35 머신 유형을 사용합니다. OVMF는 UEFI 변수를 저장할 EFI 디스크가 필요합니다. Windows 11에는 TPM 2.0도 필요합니다.</p>
          <h3>프로세서</h3>
          <p>vCPU 수는 소켓 수에 소켓당 코어 수를 곱한 값입니다. CPU 유형 <code>host</code>는 호스트 CPU 기능을 모두 노출해 가장 빠르지만, CPU 모델이 다른 노드 간의 라이브 마이그레이션은 <code>x86-64-v2-AES</code> 같은 범용 유형이 안전합니다.</p>
          <h3>메모리</h3>
          <p>메모리는 MiB 단위입니다. 벌루닝을 사용하면 호스트가 사용하지 않는 게스트 메모리를 최소 메모리까지 회수할 수 있습니다. 게스트에 벌룬 드라이버가 필요합니다.</p>
        </>
      ) : (
        <>
          <h3>System</h3>
          <p>Use OVMF (UEFI) firmware and the q35 machine type for modern operating systems. OVMF needs an EFI disk to store UEFI variables. Windows 11 also needs a TPM 2.0 device.</p>
          <h3>Processor</h3>
          <p>The number of vCPUs is the sockets multiplied by the cores per socket. The <code>host</code> CPU type exposes all host CPU features and is fastest. For live migration between nodes with different CPU models, a generic type such as <code>x86-64-v2-AES</code> is safer.</p>
          <h3>Memory</h3>
          <p>Memory is in MiB. With ballooning, the host can reclaim unused guest memory down to the minimum memory. The guest needs the balloon driver.</p>
        </>
      )}
    </HelpTopic>
  ),

  "vms.create.storage": (context) => (
    <HelpTopic context={context} header={context.language === "ko" ? "스토리지 및 네트워크 구성" : "Configure storage and network"} learnMore={[...qmDocs(context), { href: PVE_DOCS.storage, text: context.language === "ko" ? "Proxmox VE 스토리지" : "Proxmox VE storage" }]}>
      {context.language === "ko" ? (
        <>
          <h3>디스크</h3>
          <p>부팅 디스크는 SCSI 컨트롤러에 <code>scsi0</code>으로 연결됩니다. 디스크 이미지를 허용하는 스토리지만 표시됩니다. LVM-thin, ZFS, Ceph RBD 같은 블록 스토리지는 raw 형식만 지원합니다.</p>
          <p>Discard는 씬 프로비저닝 스토리지에서 삭제된 블록을 반환합니다. IO 스레드는 VirtIO SCSI single 컨트롤러와 함께 사용할 때 효과가 있습니다.</p>
          <h3>네트워크</h3>
          <p>VM은 선택한 Linux 또는 OVS 브리지에 연결됩니다. VLAN 태그를 지정하면 VLAN 인식 브리지에서 트래픽에 태그가 붙습니다. 방화벽은 데이터센터와 VM 방화벽이 모두 활성화된 경우에만 적용됩니다.</p>
        </>
      ) : (
        <>
          <h3>Disk</h3>
          <p>The boot disk is attached to the SCSI controller as <code>scsi0</code>. Only storage that allows disk images is listed. Block storage such as LVM-thin, ZFS, and Ceph RBD supports the raw format only.</p>
          <p>Discard returns deleted blocks to thin-provisioned storage. An IO thread is effective with the VirtIO SCSI single controller.</p>
          <h3>Network</h3>
          <p>The VM connects to the selected Linux or OVS bridge. A VLAN tag tags its traffic on a VLAN-aware bridge. Firewall rules apply only when both the datacenter and the VM firewall are enabled.</p>
        </>
      )}
    </HelpTopic>
  ),

  "vms.create.additional": (context) => (
    <HelpTopic context={context} header={context.language === "ko" ? "추가 설정 구성" : "Configure additional settings"} learnMore={qmDocs(context)}>
      {context.language === "ko" ? (
        <dl>
          <dt>부팅 시 시작</dt>
          <dd>노드가 부팅되면 VM을 자동으로 시작합니다.</dd>
          <dt>부팅 순서</dt>
          <dd><code>order=</code> 뒤에 장치를 세미콜론으로 구분해 나열합니다. 기본값 <code>order=scsi0;ide2;net0</code>은 디스크, ISO, 네트워크 부팅 순으로 시도합니다.</dd>
          <dt>QEMU 게스트 에이전트</dt>
          <dd>정상 종료, IP 주소 표시, 백업 중 파일 시스템 고정을 지원합니다. 게스트에 <code>qemu-guest-agent</code>를 설치해야 합니다.</dd>
          <dt>보호</dt>
          <dd>보호를 해제할 때까지 VM과 디스크를 제거할 수 없습니다.</dd>
          <dt>태그</dt>
          <dd>세미콜론으로 구분한 레이블입니다. VM 목록에서 필터링에 사용할 수 있습니다.</dd>
        </dl>
      ) : (
        <dl>
          <dt>Start at boot</dt>
          <dd>Starts the VM automatically after the node boots.</dd>
          <dt>Boot order</dt>
          <dd>List devices after <code>order=</code>, separated by semicolons. The default <code>order=scsi0;ide2;net0</code> tries the disk, then the ISO, then network boot.</dd>
          <dt>QEMU guest agent</dt>
          <dd>Supports clean shutdowns, IP address reporting, and freezing file systems during backups. Install <code>qemu-guest-agent</code> in the guest.</dd>
          <dt>Protection</dt>
          <dd>Prevents removal of the VM and its disks until you turn protection off.</dd>
          <dt>Tags</dt>
          <dd>Labels separated by semicolons. You can filter the VM list by them.</dd>
        </dl>
      )}
    </HelpTopic>
  ),
};

export default topics;
