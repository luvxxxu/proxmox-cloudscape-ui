import { HelpTopic, PVE_DOCS, type HelpTopics } from "./types";

/** Help topics for the datacenter area: storage, network, backups, and resource pools. */
const topics: HelpTopics = {
  "storage.list": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "스토리지" : "Storage"}
      learnMore={[{ href: PVE_DOCS.storage, text: language === "ko" ? "Proxmox VE 스토리지" : "Proxmox VE storage" }]}
    >
      {language === "ko" ? (
        <>
          <p>스토리지는 VM 디스크, 컨테이너 볼륨, ISO 이미지, 컨테이너 템플릿, 백업을 저장할 위치를 정의합니다. 스토리지 구성은 클러스터 전체에 적용되며 각 노드에서 사용됩니다.</p>
          <h3>공유 스토리지와 로컬 스토리지</h3>
          <ul>
            <li><strong>공유 스토리지</strong>(NFS, Ceph RBD, CephFS 등)는 모든 노드에서 같은 데이터를 봅니다. 라이브 마이그레이션과 HA에 필요합니다. 사용량은 한 번만 계산됩니다.</li>
            <li><strong>로컬 스토리지</strong>(디렉터리, LVM, ZFS 등)는 노드마다 별도의 데이터를 가집니다. 이 페이지의 사용량은 모든 노드의 합계입니다.</li>
          </ul>
          <h3>상태</h3>
          <p>일부 노드에서만 사용할 수 있는 스토리지는 사용 가능한 노드 수를 표시합니다. 노드별 상태와 용량은 스토리지 이름을 선택해 세부 정보 페이지에서 확인하세요.</p>
          <p>ISO 이미지나 컨테이너 템플릿을 업로드하려면 <strong>ISO / 템플릿 업로드</strong>를 선택합니다.</p>
        </>
      ) : (
        <>
          <p>Storage defines where Proxmox VE keeps VM disks, container volumes, ISO images, container templates, and backups. The storage configuration applies to the whole cluster, and each node uses it.</p>
          <h3>Shared and local storage</h3>
          <ul>
            <li><strong>Shared storage</strong> (such as NFS, Ceph RBD, or CephFS) shows the same data on every node. Live migration and high availability need it. Its usage is counted once.</li>
            <li><strong>Local storage</strong> (such as directories, LVM, or ZFS) holds separate data on each node. The usage on this page is the total of all nodes.</li>
          </ul>
          <h3>Status</h3>
          <p>Storage that only some nodes can reach shows how many nodes it&apos;s available on. To see the status and capacity on each node, choose the storage name to open its details.</p>
          <p>To upload an ISO image or a container template, choose <strong>Upload ISO or template</strong>.</p>
        </>
      )}
    </HelpTopic>
  ),
  "storage.detail": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "스토리지 세부 정보" : "Storage details"}
      learnMore={[{ href: PVE_DOCS.storage, text: language === "ko" ? "Proxmox VE 스토리지" : "Proxmox VE storage" }]}
    >
      {language === "ko" ? (
        <>
          <p>이 페이지에는 스토리지 구성, 노드별 상태와 용량, 스토리지에 저장된 파일과 볼륨이 표시됩니다.</p>
          <dl>
            <dt>노드</dt>
            <dd>스토리지를 사용하는 각 노드의 상태입니다. 공유 스토리지는 모든 노드에서 같은 용량을 보고합니다.</dd>
            <dt>콘텐츠</dt>
            <dd>디스크 이미지, ISO 이미지, 템플릿, 백업 등 스토리지의 내용입니다. 로컬 스토리지는 노드별로 내용이 다릅니다.</dd>
          </dl>
          <p>스토리지를 삭제하면 구성만 제거되고 기본 장치의 데이터는 그대로 남습니다.</p>
        </>
      ) : (
        <>
          <p>This page shows the storage configuration, its status and capacity on each node, and the files and volumes that it holds.</p>
          <dl>
            <dt>Nodes</dt>
            <dd>The status on each node that uses the storage. Shared storage reports the same capacity on every node.</dd>
            <dt>Content</dt>
            <dd>The disk images, ISO images, templates, and backups on the storage. Local storage has different content on each node.</dd>
          </dl>
          <p>Deleting the storage removes only its configuration. The data on the underlying device stays.</p>
        </>
      )}
    </HelpTopic>
  ),
  "storage.contentTypes": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "콘텐츠 유형" : "Content types"}
      learnMore={[{ href: PVE_DOCS.storage, text: language === "ko" ? "Proxmox VE 스토리지" : "Proxmox VE storage" }]}
    >
      {language === "ko" ? (
        <>
          <p>콘텐츠 유형은 스토리지에 저장할 수 있는 데이터를 정합니다. 파일 기반 스토리지(디렉터리, NFS, SMB/CIFS)는 모든 유형을 지원하고, 블록 스토리지(LVM, LVM-Thin, ZFS)는 디스크 이미지와 컨테이너만 지원합니다.</p>
          <dl>
            <dt>디스크 이미지</dt>
            <dd>VM 디스크입니다.</dd>
            <dt>컨테이너</dt>
            <dd>컨테이너 루트 디스크와 마운트 지점입니다.</dd>
            <dt>컨테이너 템플릿</dt>
            <dd>새 컨테이너를 만들 때 쓰는 템플릿 아카이브입니다.</dd>
            <dt>ISO 이미지</dt>
            <dd>VM 설치 미디어입니다.</dd>
            <dt>백업</dt>
            <dd>vzdump 백업 파일입니다.</dd>
            <dt>스니펫</dt>
            <dd>Cloud-init 구성이나 후크 스크립트 같은 파일입니다.</dd>
          </dl>
        </>
      ) : (
        <>
          <p>Content types decide which data the storage can hold. File-based storage (directory, NFS, SMB/CIFS) supports every type. Block storage (LVM, LVM-Thin, ZFS) supports only disk images and containers.</p>
          <dl>
            <dt>Disk image</dt>
            <dd>VM disks.</dd>
            <dt>Container</dt>
            <dd>Container root disks and mount points.</dd>
            <dt>Container template</dt>
            <dd>Template archives for new containers.</dd>
            <dt>ISO image</dt>
            <dd>Installation media for VMs.</dd>
            <dt>Backup</dt>
            <dd>vzdump backup files.</dd>
            <dt>Snippets</dt>
            <dd>Files such as cloud-init configurations and hook scripts.</dd>
          </dl>
        </>
      )}
    </HelpTopic>
  ),
  "storage.upload": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "ISO / 템플릿 업로드" : "Upload ISO or template"}
      learnMore={[{ href: PVE_DOCS.storage, text: language === "ko" ? "Proxmox VE 스토리지" : "Proxmox VE storage" }]}
    >
      {language === "ko" ? (
        <>
          <p>ISO 이미지나 컨테이너 템플릿을 노드의 스토리지에 업로드합니다. 업로드한 파일은 VM 또는 컨테이너를 만들 때 선택할 수 있습니다.</p>
          <ul>
            <li><strong>ISO 이미지</strong>는 VM의 CD/DVD 드라이브에 연결하는 설치 미디어입니다.</li>
            <li><strong>컨테이너 템플릿</strong>은 새 컨테이너의 루트 파일 시스템이 되는 아카이브입니다.</li>
          </ul>
          <p>해당 콘텐츠 유형이 활성화된 스토리지만 선택할 수 있습니다. 공유 스토리지에 업로드하면 모든 노드에서 파일을 사용할 수 있습니다.</p>
          <p>업로드가 끝날 때까지 이 페이지를 열어 두세요. 체크섬을 입력하면 Proxmox VE가 업로드한 파일을 검증합니다.</p>
        </>
      ) : (
        <>
          <p>Upload an ISO image or a container template to a storage on a node. You can then choose the file when you create a VM or a container.</p>
          <ul>
            <li><strong>ISO images</strong> are installation media that you attach to a VM&apos;s CD/DVD drive.</li>
            <li><strong>Container templates</strong> are archives that become the root file system of new containers.</li>
          </ul>
          <p>Only storage with the matching content type enabled is listed. Files on shared storage are available on every node.</p>
          <p>Keep this page open until the upload finishes. If you enter a checksum, Proxmox VE verifies the uploaded file.</p>
        </>
      )}
    </HelpTopic>
  ),
  "storage.upload.checksum": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "체크섬 검증" : "Checksum verification"}
      learnMore={[{ href: PVE_DOCS.storage, text: language === "ko" ? "Proxmox VE 스토리지" : "Proxmox VE storage" }]}
    >
      {language === "ko" ? (
        <>
          <p>다운로드 사이트는 보통 파일과 함께 체크섬(예: <code>SHA256SUMS</code>)을 공개합니다. 알고리즘과 해당 값을 입력하면 업로드 후 Proxmox VE가 파일의 체크섬을 계산합니다.</p>
          <p>값이 일치하지 않으면 업로드가 실패하고 파일은 저장되지 않습니다. 이렇게 하면 손상되거나 변조된 이미지를 사용하는 것을 막을 수 있습니다.</p>
          <p>가능하면 SHA-256 이상을 사용하세요. MD5와 SHA-1은 변조 탐지에 적합하지 않습니다.</p>
        </>
      ) : (
        <>
          <p>Download sites usually publish a checksum (for example, <code>SHA256SUMS</code>) next to the file. Enter the algorithm and the value, and Proxmox VE computes the file&apos;s checksum after the upload.</p>
          <p>If the values don&apos;t match, the upload fails and the file isn&apos;t stored. This protects you from corrupted or tampered images.</p>
          <p>Prefer SHA-256 or stronger. MD5 and SHA-1 aren&apos;t suitable for detecting tampering.</p>
        </>
      )}
    </HelpTopic>
  ),
  "network.list": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "네트워크" : "Network"}
      learnMore={[{ href: PVE_DOCS.network, text: language === "ko" ? "네트워크 구성" : "Network configuration" }]}
    >
      {language === "ko" ? (
        <>
          <p>각 노드의 네트워크 인터페이스입니다. VM과 컨테이너는 보통 Linux 브리지(<code>vmbr0</code> 등)에 연결됩니다.</p>
          <dl>
            <dt>Linux 브리지</dt>
            <dd>게스트를 물리 네트워크에 연결하는 가상 스위치입니다.</dd>
            <dt>Linux 본드</dt>
            <dd>여러 물리 인터페이스를 묶어 대역폭이나 이중화를 제공합니다.</dd>
            <dt>Linux VLAN</dt>
            <dd>태그된 VLAN 트래픽을 위한 인터페이스입니다.</dd>
          </dl>
          <h3>보류 중인 변경 사항</h3>
          <p>생성, 편집, 삭제는 먼저 보류 중인 구성(<code>/etc/network/interfaces.new</code>)에 기록됩니다. 노드에서 <strong>구성 적용</strong>을 선택해야 반영되며, <strong>변경 사항 되돌리기</strong>로 버릴 수 있습니다.</p>
          <p>잘못된 구성을 적용하면 노드에 연결할 수 없게 될 수 있으므로 콘솔 액세스를 확보한 뒤 적용하세요.</p>
        </>
      ) : (
        <>
          <p>The network interfaces of each node. VMs and containers usually connect to a Linux bridge such as <code>vmbr0</code>.</p>
          <dl>
            <dt>Linux bridge</dt>
            <dd>A virtual switch that connects guests to the physical network.</dd>
            <dt>Linux bond</dt>
            <dd>Combines several physical interfaces for more bandwidth or redundancy.</dd>
            <dt>Linux VLAN</dt>
            <dd>An interface for tagged VLAN traffic.</dd>
          </dl>
          <h3>Pending changes</h3>
          <p>Creating, editing, and deleting interfaces writes to the pending configuration (<code>/etc/network/interfaces.new</code>) first. The changes take effect when you choose <strong>Apply configuration</strong> for the node. Choose <strong>Revert changes</strong> to discard them.</p>
          <p>A wrong configuration can make the node unreachable, so make sure that you have console access before you apply it.</p>
        </>
      )}
    </HelpTopic>
  ),
  "backups.list": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "백업" : "Backups"}
      learnMore={[{ href: PVE_DOCS.backup, text: language === "ko" ? "백업 및 복원" : "Backup and restore" }]}
    >
      {language === "ko" ? (
        <>
          <p>백업을 허용하는 모든 스토리지에 있는 vzdump 백업 파일입니다. 공유 스토리지의 백업은 여러 노드에서 보이더라도 한 번만 표시됩니다.</p>
          <dl>
            <dt>지금 백업</dt>
            <dd>VM 또는 컨테이너를 즉시 백업합니다. 진행 상황은 알림에 표시됩니다.</dd>
            <dt>복원</dt>
            <dd>백업으로 게스트를 생성합니다. 이미 사용 중인 ID로는 복원할 수 없으므로 원래 게스트가 있으면 새 ID를 입력하세요.</dd>
            <dt>삭제</dt>
            <dd>백업 파일을 영구적으로 제거합니다. 보호된 백업은 보호를 해제해야 삭제할 수 있습니다.</dd>
          </dl>
          <p>예약된 백업 작업은 데이터센터의 백업 작업 구성에서 관리합니다.</p>
        </>
      ) : (
        <>
          <p>The vzdump backup files on every storage that accepts backups. A backup on shared storage is listed once, even though several nodes can see it.</p>
          <dl>
            <dt>Back up now</dt>
            <dd>Back up a VM or container immediately. The notifications show the progress.</dd>
            <dt>Restore</dt>
            <dd>Create a guest from the backup. You can&apos;t restore to an ID that&apos;s in use, so enter a new ID if the original guest still exists.</dd>
            <dt>Delete</dt>
            <dd>Permanently remove the backup file. You must remove the protection from a protected backup before you can delete it.</dd>
          </dl>
          <p>Scheduled backup jobs are managed in the datacenter backup job configuration.</p>
        </>
      )}
    </HelpTopic>
  ),
  "backups.modes": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "백업 모드" : "Backup mode"}
      learnMore={[{ href: PVE_DOCS.backup, text: language === "ko" ? "백업 모드" : "Backup modes" }]}
    >
      {language === "ko" ? (
        <dl>
          <dt>스냅샷</dt>
          <dd>게스트가 실행되는 동안 백업합니다. 다운타임이 가장 짧습니다. VM은 QEMU 게스트 에이전트가 있으면 파일 시스템을 일관되게 고정합니다.</dd>
          <dt>일시 중단</dt>
          <dd>컨테이너는 데이터를 동기화한 뒤 잠시 일시 중지합니다. VM은 스냅샷 모드와 비슷하게 동작합니다.</dd>
          <dt>중지</dt>
          <dd>게스트를 종료한 뒤 백업하고 다시 시작합니다. 일관성이 가장 높지만 다운타임이 가장 깁니다.</dd>
        </dl>
      ) : (
        <dl>
          <dt>Snapshot</dt>
          <dd>Backs up while the guest runs, with the lowest downtime. For VMs with the QEMU guest agent, the file systems are frozen for consistency.</dd>
          <dt>Suspend</dt>
          <dd>For containers, syncs the data and then briefly pauses the container. For VMs, it behaves like snapshot mode.</dd>
          <dt>Stop</dt>
          <dd>Shuts down the guest, backs it up, and starts it again. This gives the highest consistency with the longest downtime.</dd>
        </dl>
      )}
    </HelpTopic>
  ),
  "pools.list": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "리소스 풀" : "Resource pools"}
      learnMore={[{ href: PVE_DOCS.pools, text: language === "ko" ? "리소스 풀" : "Resource pools" }]}
    >
      {language === "ko" ? (
        <>
          <p>리소스 풀은 VM, 컨테이너, 스토리지를 묶는 그룹입니다. 풀 경로(<code>/pool/이름</code>)에 권한을 부여하면 풀의 모든 멤버에 적용되므로 권한 관리가 간단해집니다.</p>
          <ul>
            <li>게스트는 한 번에 하나의 풀에만 속할 수 있습니다.</li>
            <li>풀 이름을 선택하면 멤버를 추가하거나 제거할 수 있습니다.</li>
            <li>Proxmox VE는 빈 풀만 삭제하므로 먼저 모든 멤버를 제거하세요.</li>
          </ul>
        </>
      ) : (
        <>
          <p>A resource pool groups VMs, containers, and storage. Permissions that you grant on the pool path (<code>/pool/name</code>) apply to every member, which keeps permission management simple.</p>
          <ul>
            <li>A guest can be in only one pool at a time.</li>
            <li>Choose a pool name to add or remove members.</li>
            <li>Proxmox VE deletes only empty pools, so remove all members first.</li>
          </ul>
        </>
      )}
    </HelpTopic>
  ),
  "pools.detail": ({ t, language }) => (
    <HelpTopic
      context={{ t, language }}
      header={language === "ko" ? "리소스 풀 멤버" : "Resource pool members"}
      learnMore={[{ href: PVE_DOCS.pools, text: language === "ko" ? "리소스 풀" : "Resource pools" }]}
    >
      {language === "ko" ? (
        <>
          <p>이 풀에 속한 VM, 컨테이너, 스토리지입니다. 풀에 부여된 권한은 여기의 모든 멤버에 적용됩니다.</p>
          <p><strong>멤버 추가</strong>로 게스트나 스토리지를 추가합니다. 다른 풀에 속한 게스트는 먼저 그 풀에서 제거해야 합니다.</p>
          <p>멤버를 제거해도 게스트나 스토리지는 삭제되지 않습니다. 풀을 통해 받은 권한만 더 이상 적용되지 않습니다.</p>
        </>
      ) : (
        <>
          <p>The VMs, containers, and storage in this pool. Permissions granted on the pool apply to every member listed here.</p>
          <p>Choose <strong>Add member</strong> to add a guest or a storage. A guest that is in another pool must be removed from that pool first.</p>
          <p>Removing a member doesn&apos;t delete the guest or the storage. Only the permissions that came from the pool stop applying.</p>
        </>
      )}
    </HelpTopic>
  ),
};

export default topics;
